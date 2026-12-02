import type { UseQueryResult } from "@tanstack/react-query";
import type { TenantCapabilities } from "@tutorhub/api-client";

export const LAVIE_PATH = "/app/messages/lavie";

export type LavieCapabilityQuery = Pick<
  UseQueryResult<TenantCapabilities>,
  "data" | "isError" | "isPending" | "refetch"
>;

/** Fail closed: hidden while loading, on error, and whenever not enabled. */
export function lavieEnabled(capabilities: LavieCapabilityQuery) {
  return (
    !capabilities.isError &&
    capabilities.data?.features.lavie_ai?.enabled === true
  );
}
