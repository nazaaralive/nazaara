import { auth } from "@/lib/auth"
import { toNextJsHandler } from "better-auth/next-js"

// Do NOT add request or response logging to this route. Its request bodies
// carry passwords and its responses carry session cookies; logging them puts
// working credentials into Vercel's logs (this file used to do exactly that).
export const { GET, POST } = toNextJsHandler(auth.handler)
