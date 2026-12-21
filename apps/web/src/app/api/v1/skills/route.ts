import { SKILLS } from "@antproof/engine/skills";
import { json, route } from "@/lib/http";

export const GET = route(async () => json({ skills: SKILLS }), { open: true });
