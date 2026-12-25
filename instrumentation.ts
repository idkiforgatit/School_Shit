/** Next.js runs this once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("./app/api/friends/live")).goLive();
}
