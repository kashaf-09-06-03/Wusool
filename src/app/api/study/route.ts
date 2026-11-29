import { z } from "zod/v4";
import { body, route } from "@/server/http";
import {
  finishWusool,
  markWusoolFirstResult,
  recordEvents,
  saveBackground,
  saveExplain,
  saveFinal,
  saveQuestions,
  startCondition,
  startParticipant,
  startTask,
  studyState,
  withdraw,
} from "@/server/study";

export const dynamic = "force-dynamic";

export const GET = route(async () => studyState());

const Pos = z.number().int().min(1).max(1);
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), adult: z.boolean(), agree: z.boolean(), source: z.string().max(40).nullish(), device: z.unknown().optional() }),
  z.object({ action: z.literal("background"), data: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal("begin"), pos: Pos }),
  z.object({ action: z.literal("start_task"), pos: Pos }),
  z.object({ action: z.literal("first_result"), pos: Pos, outingId: z.string().max(40).nullish() }),
  z.object({ action: z.literal("finish"), pos: Pos, gaveUp: z.boolean().optional() }),
  z.object({ action: z.literal("explain"), pos: Pos, amount: z.number().nullable(), payee: z.string().max(40).nullable(), reason: z.string().max(1000) }),
  z.object({ action: z.literal("questions"), pos: Pos, data: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal("final"), data: z.record(z.string(), z.unknown()), contact: z.string().max(200).optional() }),
  z.object({ action: z.literal("events"), pos: Pos.nullable(), events: z.array(z.object({ t: z.number(), type: z.string().max(40), data: z.unknown().optional() })).max(200) }),
  z.object({ action: z.literal("withdraw") }),
]);

export const POST = route(async (req) => {
  const i = await body(req, Input);
  switch (i.action) {
    case "start":
      await startParticipant({ adult: i.adult, agree: i.agree, source: i.source ?? null, device: i.device });
      return studyState();
    case "background":
      return saveBackground(i.data);
    case "begin":
      return startCondition(i.pos);
    case "start_task":
      return startTask(i.pos);
    case "first_result":
      return markWusoolFirstResult(i.pos, i.outingId ?? null);
    case "finish":
      return finishWusool(i.pos, Boolean(i.gaveUp));
    case "explain":
      return saveExplain(i.pos, { amount: i.amount, payee: i.payee, reason: i.reason });
    case "questions":
      return saveQuestions(i.pos, i.data);
    case "final":
      return saveFinal({ ...i.data, contact: i.contact });
    case "events":
      return recordEvents(i.events, i.pos);
    case "withdraw":
      return withdraw();
  }
});
