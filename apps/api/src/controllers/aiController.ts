import { Request, Response } from "express";
import { AiRequestError, correctDraft, explainMessage, translateMessage } from "../services/aiLearning";

async function respond(res: Response, run: () => Promise<unknown>) {
  try {
    return res.json(await run());
  } catch (error) {
    if (error instanceof AiRequestError) return res.status(error.status).json({ error: error.message, code: error.code });
    throw error;
  }
}

/** POST /api/messages/:id/translate { language? }: the message in the member's native language. */
export function translate(req: Request, res: Response) {
  return respond(res, () => translateMessage(req.user!.id, String(req.params.id), req.body?.language));
}

/** POST /api/messages/:id/explain { language? }: grammar, vocabulary and idioms, in the member's native language. */
export function explain(req: Request, res: Response) {
  return respond(res, () => explainMessage(req.user!.id, String(req.params.id), req.body?.language));
}

/** POST /api/ai/correct { roomId, text }: a corrected draft and why. Not stored. */
export function correct(req: Request, res: Response) {
  return respond(res, () => correctDraft(req.user!.id, req.body?.roomId, req.body?.text));
}
