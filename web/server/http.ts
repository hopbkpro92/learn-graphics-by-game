/** Anything else could be sent here by another website without the browser asking first (CORS). */
export const isJson = (request: Request) => request.headers.get("content-type") === "application/json";
