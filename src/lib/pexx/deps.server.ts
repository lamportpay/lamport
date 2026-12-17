/** Real dependencies for the PEXX service, built per request from the server environment. */
import { currentMode } from "@/lib/app-mode.server";

import { createPexxClient } from "./client.server";
import { getPexxConfig, pexxEnabled, pexxPayoutCurrencies } from "./config.server";
import { SenderProfileKeyError, senderProfileKey } from "./profile-crypto.server";
import type { PexxDeps } from "./service.server";
import { supabasePexxStore } from "./store.server";

export function pexxDeps(): PexxDeps {
  const config = getPexxConfig();
  let profileKey: Buffer | null = null;
  try {
    profileKey = senderProfileKey();
  } catch (error) {
    if (!(error instanceof SenderProfileKeyError)) throw error;
  }
  return {
    store: supabasePexxStore(),
    client: config.configured ? createPexxClient(config) : null,
    unavailableReason: config.configured ? undefined : config.reason,
    mode: currentMode().mode,
    pexxEnabled: pexxEnabled(),
    pexxCurrencies: pexxPayoutCurrencies(),
    deductionCurrency: config.configured ? config.deductionCurrency : "USDC",
    profileKey,
  };
}
