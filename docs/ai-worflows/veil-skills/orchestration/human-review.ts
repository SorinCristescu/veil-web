/**
 * human-review.ts — async review/approval over email + notifications.
 * Turns a paused checkpoint into a ReviewRequest, and resolves it from any channel
 * by emitting `veil/game.checkpoint.resolved` back into pipeline.ts.
 */
import crypto from 'crypto';
import { inngest } from './client';

type Gate = 'places' | 'route' | 'story' | 'steps' | 'ready';
type Decision = 'approve' | 'changes' | 'reject';

const SECRET = process.env.REVIEW_TOKEN_SECRET!;
const TTL_DAYS = 30;

/** Sign a single-use, scoped, expiring action token. */
export function mintToken(specId: string, gate: Gate, decision: Decision) {
  const payload = { specId, gate, decision, nonce: crypto.randomUUID(),
                    exp: Date.now() + TTL_DAYS * 864e5 };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}
export function verifyToken(token: string) {
  const [body, sig] = token.split('.');
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) throw new Error('bad sig');
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (Date.now() > p.exp) throw new Error('expired');
  return p as { specId: string; gate: Gate; decision: Decision; nonce: string };
}

/** Build + send the review request when the pipeline pauses. */
export async function sendReviewRequest(spec: any, gate: Gate, channels = ['email','push','inapp']) {
  const card = renderArtifactCard(spec, gate);              // summary + static map image
  const links = {
    approve: actionUrl(mintToken(spec.id, gate, 'approve')),
    changes: actionUrl(mintToken(spec.id, gate, 'changes')),  // -> feedback form
    reject:  actionUrl(mintToken(spec.id, gate, 'reject')),
    studio:  `${process.env.APP_URL}/studio/games/${spec.id}/review?gate=${gate}`,
  };
  await notify(spec.createdBy, { channels, subject: `Review needed: ${spec.brief?.title ?? spec.id} — ${gate}`,
                                 card, links });
}

/** Single endpoint hit by an email button OR an inbound-email reply OR the app. */
export async function resolveFromChannel(token: string, feedback?: string, reason?: string) {
  const { specId, gate, decision, nonce } = verifyToken(token);
  if (await alreadyUsed(nonce)) return { status: 'already-resolved' };  // idempotent
  await markUsed(nonce);
  await inngest.send({
    name: 'veil/game.checkpoint.resolved',
    data: { specId, gate, decision, feedback, reason, actor: 'creator' },
  });
  return { status: 'ok', decision };
}

/** Inbound email reply -> resolve. The token is bound in the reply-to address. */
export async function onInboundEmail(msg: { to: string; text: string }) {
  const token = tokenFromReplyTo(msg.to);
  const text = msg.text.trim().toLowerCase();
  if (text.startsWith('approve')) return resolveFromChannel(token);
  if (text.startsWith('reject'))  return resolveFromChannel(token, undefined, msg.text);
  return resolveFromChannel(token, msg.text);  // anything else = change request feedback
}

/** One digest for a whole batch instead of N pings. */
export async function sendBatchDigest(batchId: string, board: any[]) {
  const ready  = board.filter(g => g.stage === 'ready');
  const paused = board.filter(g => g.escalation);
  await notify(board[0].createdBy, {
    channels: ['email'], subject: `Veil batch ${batchId}: ${ready.length} ready, ${paused.length} need you`,
    digest: { ready, paused: paused.map(g => ({ ...g, links: gateLinks(g.specId, g.gate) })) },
  });
}

// --- helpers (impl elsewhere) ---
declare function renderArtifactCard(spec: any, gate: Gate): string;
declare function actionUrl(token: string): string;
declare function gateLinks(specId: string, gate: Gate): Record<string, string>;
declare function notify(userId: string, msg: any): Promise<void>;
declare function alreadyUsed(nonce: string): Promise<boolean>;
declare function markUsed(nonce: string): Promise<void>;
declare function tokenFromReplyTo(addr: string): string;
