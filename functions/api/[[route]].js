import { createApiHandler } from "../../netlify/functions/api.mjs";

export async function onRequest(context) {
  return createApiHandler(context.env)(context.request);
}
