import { CONCORDIUM_TESTNET_CAIP2, toConcordiumFacilitatorSigner } from "@x402/concordium";
import { ExactConcordiumScheme as FacilitatorScheme } from "@x402/concordium/exact/facilitator";
import { ExactConcordiumScheme as ServerScheme } from "@x402/concordium/exact/server";
import { x402Facilitator } from "@x402/core/facilitator";
import type { FacilitatorClient } from "@x402/core/server";
import type { SupportedResponse } from "@x402/core/types";
import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import type { MiddlewareHandler } from "hono";

export interface PaymentConfig {
  /** Concordium account that sponsors fees and settles payments (our facilitator). */
  facilitatorAddress: string;
  facilitatorKey: string;
  /** Account that receives deep-check payments. Fixed server-side, never taken from a request. */
  payTo: string;
  priceMicroCcd: bigint;
  grpc: { host: string; port: number };
}

/**
 * x402 paywall for GET /v1/deep-check/:id, paid in CCD on Concordium testnet, settled by an in-process facilitator.
 * The facilitator enforces @x402/concordium's nine rules (recipient, exact amount, asset, expiry bound, payload safety, ...)
 * before it adds its sponsor signature, so it only ever pays fees for a transfer of exactly our price to our account.
 */
export function buildPaywall(cfg: PaymentConfig): MiddlewareHandler {
  const facilitator = new x402Facilitator().register(
    CONCORDIUM_TESTNET_CAIP2,
    new FacilitatorScheme({
      signer: toConcordiumFacilitatorSigner(cfg.facilitatorAddress, cfg.facilitatorKey, { host: cfg.grpc.host, port: cfg.grpc.port, useTls: true }),
      requireFinalization: true,
      maxExpiryOffsetSeconds: 300,
    }),
  );

  const local: FacilitatorClient = {
    verify: facilitator.verify.bind(facilitator),
    settle: facilitator.settle.bind(facilitator),
    // Same fields as SupportedResponse; only `network` is typed as a plain string by the facilitator.
    getSupported: async () => facilitator.getSupported() as SupportedResponse,
  };
  const server = new x402ResourceServer(local).register(CONCORDIUM_TESTNET_CAIP2, new ServerScheme());

  return paymentMiddleware(
    {
      "GET /v1/deep-check/*": {
        accepts: [
          {
            scheme: "exact",
            network: CONCORDIUM_TESTNET_CAIP2,
            payTo: cfg.payTo,
            price: { amount: cfg.priceMicroCcd.toString(), asset: "CCD" },
            maxTimeoutSeconds: 120,
          },
        ],
        description: "Quorrel deep check: re-verifies an agent's Concordium identity backing live, right now",
        mimeType: "application/json",
      },
    },
    server,
  );
}
