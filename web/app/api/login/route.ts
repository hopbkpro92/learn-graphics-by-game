// POST { username, password } logs in, DELETE logs out. Other websites can send neither: see isJson and CORS.
import { isJson } from "../../../server/http.ts";
import { loginMethod } from "../../../server/login-method.ts";
import { endSession, startSession } from "../../../server/session.ts";

export async function POST(request: Request) {
  if (!isJson(request)) return Response.json({ error: "Content-Type must be application/json" }, { status: 415 });
  const { username, password } = (await request.json().catch(() => null)) ?? {};
  if (typeof username !== "string" || typeof password !== "string" || username.length > 256 || password.length > 1024) {
    return Response.json({ error: "username and password must be strings" }, { status: 400 });
  }
  try {
    const identity = await loginMethod.verify(username.trim(), password);
    if (!identity) return Response.json({ error: "Wrong username or password" }, { status: 401 });
    await startSession(identity, request.headers.get("x-forwarded-proto") === "https");
    return Response.json({ name: identity.name });
  } catch (error) {
    console.error("Login is unavailable:", error);
    return Response.json({ error: "Login is unavailable" }, { status: 503 });
  }
}

export async function DELETE() {
  await endSession();
  return Response.json({});
}
