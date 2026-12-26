/// <reference types="jest" />
/*
 * Client receipts: this device acks DELIVERY (batched) for messages from
 * others only, catches up with message:sync on connect, retries acks the
 * server did not confirm, and keeps sender statuses monotonic.
 */
import {
  applyStatusUpdates,
  getLiveStatus,
  installReceipts,
  maxStatus,
  resetReceipts,
} from "@/socket/receipts";

const makeSocket = (opts: { ackOk?: boolean; sync?: any[] } = {}) => {
  const handlers: Record<string, Function[]> = {};
  const sent: { event: string; payload: any }[] = [];
  const socket: any = {
    connected: true,
    on: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
    off: jest.fn(),
    emit: jest.fn(),
    timeout: () => ({
      emit: (event: string, payload: any, cb: Function) => {
        sent.push({ event, payload });
        if (event === "message:sync") cb(null, { success: true, data: opts.sync ?? [] });
        if (event === "message:delivered") cb(opts.ackOk === false ? new Error("timeout") : null, { success: opts.ackOk !== false });
      },
    }),
  };
  const fire = (e: string, p: any) => (handlers[e] || []).forEach((h) => h(p));
  return { socket, sent, fire };
};

beforeEach(() => {
  jest.useFakeTimers();
  resetReceipts();
});
afterEach(() => jest.useRealTimers());

describe("delivery acks", () => {
  it("acks messages from others in one batch, never my own", () => {
    const { socket, sent, fire } = makeSocket();
    installReceipts(socket, () => "me");
    sent.length = 0;
    fire("newMessage", { success: true, data: { _id: "a", sender: { id: "bob" } } });
    fire("newMessage", { success: true, data: { _id: "b", sender: { id: "carol" } } });
    fire("newMessage", { success: true, data: { _id: "c", sender: { id: "me" } } });
    jest.advanceTimersByTime(300);
    const acks = sent.filter((s) => s.event === "message:delivered");
    expect(acks).toHaveLength(1);
    expect(acks[0].payload.ids.sort()).toEqual(["a", "b"]);
  });

  it("on connect, syncs and acks what was missed while offline", () => {
    const { socket, sent } = makeSocket({ sync: [{ _id: "x1" }, { _id: "x2" }] });
    installReceipts(socket, () => "me");
    jest.advanceTimersByTime(300);
    expect(sent.some((s) => s.event === "message:sync")).toBe(true);
    const ack = sent.find((s) => s.event === "message:delivered");
    expect(ack?.payload.ids).toEqual(["x1", "x2"]);
  });

  it("an unconfirmed ack is kept and sent again on reconnect", () => {
    let ackOk = false;
    const handlers: Record<string, Function[]> = {};
    const acks: string[][] = [];
    const socket: any = {
      connected: true,
      on: (e: string, h: Function) => ((handlers[e] ||= []).push(h)),
      timeout: () => ({
        emit: (event: string, payload: any, cb: Function) => {
          if (event === "message:sync") return cb(null, { success: true, data: [] });
          acks.push(payload.ids);
          cb(ackOk ? null : new Error("timeout"), { success: ackOk });
        },
      }),
    };
    const fire = (e: string, p: any) => (handlers[e] || []).forEach((h) => h(p));

    installReceipts(socket, () => "me");
    fire("newMessage", { success: true, data: { _id: "r1", sender: { id: "bob" } } });
    jest.advanceTimersByTime(300);
    expect(acks).toEqual([["r1"]]);

    ackOk = true;
    fire("connect", undefined);
    jest.advanceTimersByTime(300);
    expect(acks).toEqual([["r1"], ["r1"]]);

    // confirmed now: nothing is resent on the next connect
    fire("connect", undefined);
    jest.advanceTimersByTime(300);
    expect(acks).toHaveLength(2);
  });
});

describe("status store", () => {
  it("only moves forward", () => {
    applyStatusUpdates([{ messageId: "m", status: "delivered" }]);
    applyStatusUpdates([{ messageId: "m", status: "sent" }]);
    expect(getLiveStatus("m")).toBe("delivered");
    applyStatusUpdates([{ messageId: "m", status: "read" }]);
    applyStatusUpdates([{ messageId: "m", status: "delivered" }]);
    expect(getLiveStatus("m")).toBe("read");
    applyStatusUpdates([{ messageId: "m", status: "bogus" as any }]);
    expect(getLiveStatus("m")).toBe("read");
  });

  it("maxStatus picks the further state", () => {
    expect(maxStatus("sent", "read")).toBe("read");
    expect(maxStatus("read", undefined)).toBe("read");
    expect(maxStatus(undefined, "delivered")).toBe("delivered");
    expect(maxStatus(null, null)).toBeUndefined();
  });

  it("logout clears everything", () => {
    applyStatusUpdates([{ messageId: "z", status: "read" }]);
    resetReceipts();
    expect(getLiveStatus("z")).toBeUndefined();
  });
});
