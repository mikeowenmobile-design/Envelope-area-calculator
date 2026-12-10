/**
 * The ONE place the app talks to an AI model. Server-only.
 *
 * TO BE CONNECTED IN LOVABLE: implement callModel() with Lovable's AI gateway
 * (LOVABLE_API_KEY stays on the server). Requirements:
 *   - a model that reads images well (a Claude Sonnet or Opus model from the gateway if available)
 *   - send `system` as the system prompt, and one user message made of `text` followed by every
 *     image in `images` (each is a data URL, "data:image/jpeg;base64,...") in order
 *   - allow `maxTokens` output tokens (default 8000), temperature 0 if the model accepts it
 *   - return the model's reply text exactly; throw an Error with a short readable message on failure
 *     (402 = out of credits, 429 = rate limited)
 * Nothing else in the app needs to change.
 */
export type ModelInput = {
  system: string;
  text: string;
  images?: string[];
  maxTokens?: number;
};

export const AI_NOT_CONNECTED = "AI_NOT_CONNECTED";

export async function callModel(input: ModelInput): Promise<string> {
  void input;
  throw new Error(AI_NOT_CONNECTED);
}
