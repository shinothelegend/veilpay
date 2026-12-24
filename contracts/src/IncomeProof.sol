// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ConfidentialPayrollVault} from "./ConfidentialPayrollVault.sol";
import {VeilPayFactory} from "./VeilPayFactory.sol";

/// @title IncomeProof
/// @notice Lets a contributor prove "I was paid at least X" to one person, without showing what they were paid.
///
/// @dev The contract adds up payments that VEILPAY vaults really made, under encryption, and compares the sum with an
/// encrypted minimum. The verifier can decrypt the minimum and the yes or no. They never get access to a payment or to
/// the sum.
///
/// 1. The minimum is encrypted. In the clear, it would tell everyone roughly what the contributor earns, because
///    people mostly send proofs that hold.
/// 2. Leaving out a payslip can only lower the sum, and no payslip counts twice. A "yes" is therefore true whatever
///    the contributor picked.
/// 3. The contributor must first allow this contract to use the payments, with `ACL.allow`. That access is
///    permanent, but nobody can use it through this contract except the contributor: {prove} reads only the payments
///    of `msg.sender`.
///
/// A proof says what a vault paid. It does not say who is behind that vault, so the verifier has to know the
/// employer's address.
contract IncomeProof {
    struct Proof {
        address contributor;
        address vault;
        address verifier;
        uint48 createdAt;
        /// @dev When the first and the last of the counted payrolls were paid.
        uint48 from;
        uint48 until;
        uint8 payrolls;
        euint64 minimum;
        ebool holds;
    }

    /// @notice Same bound as a payroll, which keeps the encrypted sum within FHEVM's depth limit.
    uint256 public constant MAX_PAYROLLS = 16;

    VeilPayFactory public immutable factory;

    Proof[] private _proofs;
    mapping(address contributor => uint256[] ids) private _madeBy;
    mapping(address verifier => uint256[] ids) private _madeFor;

    event IncomeProven(
        uint256 indexed id, address indexed contributor, address indexed verifier, address vault
    );

    error NotVault(address vault);
    error InvalidVerifier(address verifier);
    error InvalidPayrollCount(uint256 count);
    error PayrollsNotAscending();
    error PayrollNotPaid(uint256 batchId);
    error MissingInputProof();
    error UnknownProof(uint256 id);

    constructor(VeilPayFactory factory_) {
        FHE.setCoprocessor(ZamaConfig.getCoprocessorConfig());
        factory = factory_;
    }

    /// @param batchIds Payrolls of `vault` that paid the caller, in ascending order.
    /// @param minimum Encrypted for this contract and the caller.
    /// @param verifier The only other person who can read the minimum and the answer.
    function prove(
        address vault,
        uint256[] calldata batchIds,
        externalEuint64 minimum,
        bytes calldata inputProof,
        address verifier
    ) external returns (uint256 id) {
        // Anyone can deploy a contract that claims to have paid a fortune. Only the factory's vaults count.
        require(factory.isVault(vault), NotVault(vault));
        require(verifier != address(0) && verifier != msg.sender, InvalidVerifier(verifier));
        require(batchIds.length != 0 && batchIds.length <= MAX_PAYROLLS, InvalidPayrollCount(batchIds.length));
        require(inputProof.length != 0, MissingInputProof());

        id = _proofs.length;
        Proof storage proof = _proofs.push();
        proof.contributor = msg.sender;
        proof.vault = vault;
        proof.verifier = verifier;
        proof.createdAt = uint48(block.timestamp);
        proof.payrolls = uint8(batchIds.length);

        euint128 total = _sumPaid(proof, ConfidentialPayrollVault(vault), batchIds);
        proof.minimum = FHE.fromExternal(minimum, inputProof);
        proof.holds = FHE.ge(total, FHE.asEuint128(proof.minimum));

        FHE.allowThis(proof.minimum);
        FHE.allow(proof.minimum, msg.sender);
        FHE.allow(proof.minimum, verifier);
        FHE.allowThis(proof.holds);
        FHE.allow(proof.holds, msg.sender);
        FHE.allow(proof.holds, verifier);

        _madeBy[msg.sender].push(id);
        _madeFor[verifier].push(id);
        emit IncomeProven(id, msg.sender, verifier, vault);
    }

    function getProof(uint256 id) external view returns (Proof memory) {
        require(id < _proofs.length, UnknownProof(id));
        return _proofs[id];
    }

    function proofCount() external view returns (uint256) {
        return _proofs.length;
    }

    function proofsBy(address contributor) external view returns (uint256[] memory) {
        return _madeBy[contributor];
    }

    function proofsFor(address verifier) external view returns (uint256[] memory) {
        return _madeFor[verifier];
    }

    /// @notice Zama protocol id, read by FHEVM tooling.
    function confidentialProtocolId() external view returns (uint256) {
        return ZamaConfig.getConfidentialProtocolId();
    }

    /// @dev Encrypted sum of what the caller was paid. Notes the period in `proof`. Nobody is granted the sum.
    function _sumPaid(Proof storage proof, ConfidentialPayrollVault vault, uint256[] calldata batchIds)
        private
        returns (euint128)
    {
        euint128[] memory paid = new euint128[](batchIds.length);
        uint48 from = type(uint48).max;
        uint48 until;
        for (uint256 i = 0; i < batchIds.length; ++i) {
            uint256 batchId = batchIds[i];
            require(i == 0 || batchId > batchIds[i - 1], PayrollsNotAscending());
            ConfidentialPayrollVault.Batch memory batch = vault.getBatch(batchId);
            require(batch.status == ConfidentialPayrollVault.BatchStatus.Executed, PayrollNotPaid(batchId));

            // Payrolls can be paid out of order.
            if (batch.closedAt < from) from = batch.closedAt;
            if (batch.closedAt > until) until = batch.closedAt;
            // Reverts if the caller is not in this payroll. `paid` is what the token moved, not what was asked for.
            paid[i] = FHE.asEuint128(vault.getPayment(batchId, msg.sender).paid);
        }
        proof.from = from;
        proof.until = until;
        return FHE.sum(paid);
    }
}
