import { BaseError, ContractFunctionRevertedError, InsufficientFundsError, UserRejectedRequestError } from "viem";

const NO_GAS = "This wallet has too little test BNB to pay the network fee. Get some from the faucet.";

/** Contract errors, in words that say what to do next. */
const REVERTS: Record<string, string> = {
  NotOwner: "Only the organization's owner can do this. Switch to the owner's wallet.",
  NotManager: "This wallet is not a payroll manager here. Ask the owner to add it in Settings.",
  NotPendingOwner: "Ownership was not offered to this wallet.",
  BudgetNotSet: "Set a spending limit before submitting payroll.",
  BatchNotPending: "This payroll is already closed. It cannot be paid or changed again.",
  UnknownBatch: "This payroll does not exist.",
  InactiveContributor: "Someone in this payroll is no longer active. Reactivate them in Contributors or leave them out.",
  DuplicateContributor: "The same address is listed twice, or is already active.",
  InvalidContributor: "This address cannot be a contributor.",
  InvalidBatchSize: "A payroll can hold 1 to 16 people. Split larger teams into several payrolls.",
  MissingInputProof: "The encrypted amounts arrived without a proof. Encrypt them again.",
  InvalidVerifier: "Enter the other person's wallet address, not your own.",
  PayrollNotPaid: "One of these payrolls was not paid, so it cannot count.",
  NotVault: "This employer's contract was not made by VEILPAY, so its payments cannot be proven here.",
  EnforcedPause: "The cUSDC test token is paused by its operator. Try again later.",
};

const SDK_ERRORS: Record<string, string> = {
  SigningRejectedError: "You declined the signature. Nothing changed.",
  EncryptionFailedError: "The amounts could not be encrypted. Check your connection and try again.",
  NoCiphertextError: "This value is still being computed. Try again in a few seconds.",
  NotEntitledError: "This wallet is not on the value's access list.",
  RelayerRequestFailedError: "Zama's relayer did not answer. Try again in a moment.",
  InsufficientConfidentialBalanceError: "Your confidential balance is smaller than this amount.",
};

export function explainError(error: unknown): string {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return "You declined the request in your wallet. Nothing was sent.";
    if (error.walk((e) => e instanceof InsufficientFundsError)) return NO_GAS;
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName ?? "";
      if (REVERTS[name]) return REVERTS[name];
      return `The contract refused this transaction${name ? ` (${name})` : ""}. Nothing was changed.`;
    }
    return error.shortMessage;
  }
  if (error instanceof Error) {
    // The Zama SDK wraps the wallet's and the contract's errors. The reason is in the cause.
    if (error.cause instanceof BaseError) return explainError(error.cause);
    if (/insufficient funds/i.test(`${error.message} ${error.cause instanceof Error ? error.cause.message : ""}`)) return NO_GAS;
    if (/rejected|denied/i.test(error.message)) return "You declined the request in your wallet. Nothing was sent.";
    return SDK_ERRORS[error.name] ?? error.message;
  }
  return "Something went wrong. Nothing was changed.";
}
