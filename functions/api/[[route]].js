import { createApiHandler } from "../_lib/api.mjs";

export async function onRequest(context) {
  return createApiHandler(context.env)(context.request);
}
