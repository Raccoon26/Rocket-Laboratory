export const foundationFixture = { left: 19, right: 23, expected: 42 } as const;

export type FoundationReply =
  | { status: "ready"; result: number }
  | { status: "failed" };

export function matchesFoundationFixture(reply: unknown): boolean {
  return (
    typeof reply === "object" &&
    reply !== null &&
    "status" in reply &&
    reply.status === "ready" &&
    "result" in reply &&
    reply.result === foundationFixture.expected
  );
}
