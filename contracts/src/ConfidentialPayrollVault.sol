// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {EncryptedBudgetGuard} from "./EncryptedBudgetGuard.sol";
import {PayrollAccessManager} from "./PayrollAccessManager.sol";
import {IVeilPayRegistry} from "./IVeilPayRegistry.sol";

/// @title ConfidentialPayrollVault
/// @notice Holds one organization's ERC-7984 treasury and pays its contributors in encrypted amounts.
///
/// @dev Because the vault itself holds the tokens, the Budget Guard is enforced and not advisory: the only path
/// from treasury to contributor runs through {executeBatch}, which computes every payout as
/// `select(approved, amount, 0)` on a verdict evaluated in the same transaction.
///
/// Batches are atomic. A plaintext failure (paused token, blocked recipient) reverts all of it and the batch stays
/// pending. An encrypted failure (over the limit, treasury too small) pays zero to all. In neither case are some
/// contributors paid and others not.
contract ConfidentialPayrollVault is
    Initializable,
    ReentrancyGuardTransient,
    PayrollAccessManager,
    EncryptedBudgetGuard
{
    enum BatchStatus {
        None,
        Pending,
        Executed,
        Cancelled
    }

    struct Batch {
        address manager;
        BatchStatus status;
        uint8 size;
        uint32 cycle;
        uint48 submittedBlock;
        uint48 submittedAt;
        address closedBy;
        uint48 closedBlock;
        uint48 closedAt;
        euint128 total;
        Verdict verdict;
    }

    struct Payment {
        address contributor;
        /// @dev What the manager asked for.
        euint64 amount;
        /// @dev What the token really moved. Uninitialized until the batch is executed.
        euint64 paid;
    }

    struct Contributor {
        bool known;
        bool active;
        uint48 addedAt;
    }

    /// @notice Largest batch that stays clear of the FHEVM per-transaction depth limit when executed.
    uint256 public constant MAX_BATCH_SIZE = 16;

    IERC7984 private _token;
    IVeilPayRegistry private _registry;

    address[] private _roster;
    mapping(address account => Contributor) private _contributors;

    Batch[] private _batches;
    mapping(uint256 batchId => Payment[]) private _payments;
    mapping(uint256 batchId => mapping(address contributor => uint256 indexPlusOne)) private _paymentIndex;
    mapping(address contributor => uint256[] batchIds) private _paidIn;

    event ContributorUpdated(address indexed contributor, bool active);
    event BatchSubmitted(uint256 indexed batchId, address indexed manager, uint256 size);
    event BatchReevaluated(uint256 indexed batchId, address indexed by);
    event BatchExecuted(uint256 indexed batchId, address indexed by);
    event BatchCancelled(uint256 indexed batchId, address indexed by);
    event TreasuryFunded(address indexed from);
    event TreasuryWithdrawn(address indexed to);

    error InvalidContributor(address account);
    error InactiveContributor(address account);
    error DuplicateContributor(address account);
    error InvalidBatchSize(uint256 size);
    error LengthMismatch();
    error MissingInputProof();
    error UnknownBatch(uint256 batchId);
    error BatchNotPending(uint256 batchId, BatchStatus status);

    constructor() {
        _disableInitializers();
    }

    /// @dev Vaults are ERC-1167 clones, which skip constructors, so the coprocessor is configured here.
    function initialize(address owner_, IERC7984 token_, IVeilPayRegistry registry_) external initializer {
        FHE.setCoprocessor(ZamaConfig.getCoprocessorConfig());
        _token = token_;
        _registry = registry_;
        _initOwner(owner_);
    }

    // ---------------------------------------------------------------------------------------------
    // Budget and treasury (owner)
    // ---------------------------------------------------------------------------------------------

    /// @notice Sets the encrypted spending limit.
    /// @param startNewCycle True to reset the spent counter, false to adjust the limit of the running cycle.
    function setBudget(externalEuint64 limit, bytes calldata inputProof, bool startNewCycle)
        external
        onlyOwner
    {
        _setLimit(_import(limit, inputProof), startNewCycle, msg.sender);
    }

    /// @notice Moves an encrypted amount from the owner's confidential balance into the treasury.
    /// @dev The owner must first make this vault an operator on the token. If the balance is too small the token
    /// moves an encrypted zero instead of reverting, so check the treasury afterwards.
    function fundTreasury(externalEuint64 amount, bytes calldata inputProof) external nonReentrant onlyOwner {
        euint64 value = _import(amount, inputProof);
        FHE.allowTransient(value, address(_token));
        _token.confidentialTransferFrom(msg.sender, address(this), value);
        _grantTreasuryTo(msg.sender);
        emit TreasuryFunded(msg.sender);
    }

    /// @notice Returns an encrypted amount from the treasury to the owner.
    function withdrawTreasury(externalEuint64 amount, bytes calldata inputProof)
        external
        nonReentrant
        onlyOwner
    {
        euint64 value = _import(amount, inputProof);
        FHE.allowTransient(value, address(_token));
        _token.confidentialTransfer(msg.sender, value);
        _grantTreasuryTo(msg.sender);
        emit TreasuryWithdrawn(msg.sender);
    }

    /// @notice Grants the owner access to the current balance handle.
    /// @dev Only needed after someone sends tokens to the vault directly, which creates a handle that this
    /// contract has not seen.
    function refreshTreasuryAccess() external onlyOwner {
        _grantTreasuryTo(msg.sender);
    }

    // ---------------------------------------------------------------------------------------------
    // Roster (owner)
    // ---------------------------------------------------------------------------------------------

    /// @notice Adds contributors, or reactivates existing ones.
    /// @dev Owner only: a manager who could add recipients could route the budget to themselves.
    function addContributors(address[] calldata accounts) external onlyOwner {
        for (uint256 i = 0; i < accounts.length; ++i) {
            address account = accounts[i];
            require(
                account != address(0) && account != address(this) && account != address(_token),
                InvalidContributor(account)
            );
            Contributor storage contributor = _contributors[account];
            require(!contributor.active, DuplicateContributor(account));
            contributor.active = true;
            if (!contributor.known) {
                contributor.known = true;
                contributor.addedAt = uint48(block.timestamp);
                _roster.push(account);
                _registry.linkEmployment(account);
            }
            emit ContributorUpdated(account, true);
        }
    }

    /// @notice Stops a contributor from being added to new batches. Batches already pending are not affected:
    /// cancel them if they must not be paid.
    function deactivateContributor(address account) external onlyOwner {
        require(_contributors[account].active, InactiveContributor(account));
        _contributors[account].active = false;
        emit ContributorUpdated(account, false);
    }

    // ---------------------------------------------------------------------------------------------
    // Payroll (manager)
    // ---------------------------------------------------------------------------------------------

    /// @notice Submits encrypted payments, totals them under encryption and runs the Budget Guard.
    /// @dev Never reverts on the encrypted outcome. The submitting manager and the owner can decrypt the verdict.
    /// @param amounts Handles encrypted for this vault and for the calling manager, sharing one `inputProof`.
    function submitBatch(
        address[] calldata accounts,
        externalEuint64[] calldata amounts,
        bytes calldata inputProof
    ) external onlyManager returns (uint256 batchId) {
        uint256 size = accounts.length;
        require(size != 0 && size <= MAX_BATCH_SIZE, InvalidBatchSize(size));
        require(size == amounts.length, LengthMismatch());

        batchId = _batches.length;
        address owner_ = owner();
        euint64[] memory values = new euint64[](size);

        for (uint256 i = 0; i < size; ++i) {
            address account = accounts[i];
            require(_contributors[account].active, InactiveContributor(account));
            require(_paymentIndex[batchId][account] == 0, DuplicateContributor(account));

            euint64 value = _import(amounts[i], inputProof);
            FHE.allowThis(value);
            FHE.allow(value, msg.sender);
            FHE.allow(value, owner_);

            values[i] = value;
            _payments[batchId].push(Payment({contributor: account, amount: value, paid: euint64.wrap(0)}));
            _paymentIndex[batchId][account] = i + 1;
        }

        euint128 total = _aggregate(values);
        FHE.allowThis(total);
        FHE.allow(total, msg.sender);
        FHE.allow(total, owner_);

        Batch storage batch = _batches.push();
        batch.manager = msg.sender;
        batch.status = BatchStatus.Pending;
        batch.size = uint8(size);
        batch.submittedBlock = uint48(block.number);
        batch.submittedAt = uint48(block.timestamp);
        batch.total = total;
        _runGuard(batch);

        emit BatchSubmitted(batchId, msg.sender, size);
    }

    /// @notice Runs the guard again, for example after the owner raised the limit or topped up the treasury.
    function reevaluateBatch(uint256 batchId) external onlyManager {
        _runGuard(_pendingBatch(batchId));
        emit BatchReevaluated(batchId, msg.sender);
    }

    /// @notice Pays a pending batch, once.
    /// @dev The guard runs again here on the current limit, spending and balance, so an old approval is never
    /// trusted. If it fails, every contributor receives an encrypted zero, nothing is spent, and the managers see
    /// `approved = false`. The batch is closed either way, which rules out a second payout.
    function executeBatch(uint256 batchId) external nonReentrant onlyManager {
        Batch storage batch = _pendingBatch(batchId);
        _close(batch, BatchStatus.Executed);

        ebool approved = _runGuard(batch);
        address owner_ = owner();
        _consume(approved, batch.total, owner_);

        euint64 zero = FHE.asEuint64(0);
        Payment[] storage payments = _payments[batchId];
        for (uint256 i = 0; i < payments.length; ++i) {
            Payment storage payment = payments[i];
            address contributor = payment.contributor;

            euint64 payout = FHE.select(approved, payment.amount, zero);
            FHE.allowTransient(payout, address(_token));
            // The token grants the transferred amount to the vault and to the contributor.
            euint64 paid = _token.confidentialTransfer(contributor, payout);
            FHE.allow(paid, batch.manager);
            FHE.allow(paid, owner_);

            payment.paid = paid;
            _paidIn[contributor].push(batchId);
        }

        _grantTreasuryTo(owner_);
        emit BatchExecuted(batchId, msg.sender);
    }

    /// @notice Permanently closes a pending batch without paying it.
    function cancelBatch(uint256 batchId) external onlyManager {
        _close(_pendingBatch(batchId), BatchStatus.Cancelled);
        emit BatchCancelled(batchId, msg.sender);
    }

    // ---------------------------------------------------------------------------------------------
    // Views. Encrypted values are returned as handles, which are public and reveal nothing.
    // ---------------------------------------------------------------------------------------------

    function token() external view returns (address) {
        return address(_token);
    }

    function registry() external view returns (address) {
        return address(_registry);
    }

    function encryptedTreasury() public view returns (euint64) {
        return _token.confidentialBalanceOf(address(this));
    }

    function roster() external view returns (address[] memory accounts, Contributor[] memory details) {
        accounts = _roster;
        details = new Contributor[](accounts.length);
        for (uint256 i = 0; i < accounts.length; ++i) {
            details[i] = _contributors[accounts[i]];
        }
    }

    function isActiveContributor(address account) external view returns (bool) {
        return _contributors[account].active;
    }

    function batchCount() external view returns (uint256) {
        return _batches.length;
    }

    function getBatch(uint256 batchId) external view returns (Batch memory) {
        require(batchId < _batches.length, UnknownBatch(batchId));
        return _batches[batchId];
    }

    function getPayments(uint256 batchId) external view returns (Payment[] memory) {
        require(batchId < _batches.length, UnknownBatch(batchId));
        return _payments[batchId];
    }

    /// @notice Executed batches that included `contributor`.
    function paidBatchesOf(address contributor) external view returns (uint256[] memory) {
        return _paidIn[contributor];
    }

    function getPayment(uint256 batchId, address contributor) external view returns (Payment memory) {
        uint256 index = _paymentIndex[batchId][contributor];
        require(index != 0, InvalidContributor(contributor));
        return _payments[batchId][index - 1];
    }

    /// @notice Zama protocol id, read by FHEVM tooling.
    function confidentialProtocolId() external view returns (uint256) {
        return ZamaConfig.getConfidentialProtocolId();
    }

    // ---------------------------------------------------------------------------------------------
    // Internals
    // ---------------------------------------------------------------------------------------------

    /// @dev `FHE.fromExternal` also accepts an existing handle with an empty proof. That path is for contracts
    /// passing handles on. Users must always prove knowledge of a fresh input.
    function _import(externalEuint64 value, bytes calldata inputProof) private returns (euint64) {
        require(inputProof.length != 0, MissingInputProof());
        return FHE.fromExternal(value, inputProof);
    }

    function _pendingBatch(uint256 batchId) private view returns (Batch storage batch) {
        require(batchId < _batches.length, UnknownBatch(batchId));
        batch = _batches[batchId];
        require(batch.status == BatchStatus.Pending, BatchNotPending(batchId, batch.status));
    }

    function _close(Batch storage batch, BatchStatus status) private {
        batch.status = status;
        batch.closedBy = msg.sender;
        batch.closedBlock = uint48(block.number);
        batch.closedAt = uint48(block.timestamp);
    }

    /// @dev Evaluates and stores the verdict. The managers learn pass or fail and which check failed, but never
    /// the limit, the amount spent or the balance behind it.
    function _runGuard(Batch storage batch) private returns (ebool) {
        euint64 treasury = encryptedTreasury();
        if (!FHE.isInitialized(treasury)) treasury = FHE.asEuint64(0);

        Verdict memory verdict = _evaluate(batch.total, treasury);
        _grantVerdict(verdict.withinBudget, batch.manager);
        _grantVerdict(verdict.funded, batch.manager);
        _grantVerdict(verdict.approved, batch.manager);

        batch.cycle = budgetCycle();
        batch.verdict = verdict;
        return verdict.approved;
    }

    function _grantVerdict(ebool flag, address manager) private {
        FHE.allowThis(flag);
        FHE.allow(flag, manager);
        FHE.allow(flag, owner());
        if (msg.sender != manager) FHE.allow(flag, msg.sender);
    }

    function _grantTreasuryTo(address reader) private {
        euint64 treasury = encryptedTreasury();
        if (FHE.isInitialized(treasury)) FHE.allow(treasury, reader);
    }

    function _onWorkspaceAccess(address account) internal override {
        _registry.linkWorkspace(account);
    }

    function _onOwnerChanged(address newOwner) internal override {
        _grantBudgetTo(newOwner);
        _grantTreasuryTo(newOwner);
    }
}
