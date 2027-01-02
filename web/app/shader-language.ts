// The language of the shaders is a choice of the Learner, kept in the browser like the language of the texts.
import { SHADER_LANGUAGES, type ShaderLanguage } from "@lgbg/content";
import { cookies } from "next/headers";

export async function currentShaderLanguage(): Promise<ShaderLanguage> {
  const chosen = (await cookies()).get("shader-language")?.value;
  return SHADER_LANGUAGES.find((language) => language === chosen) ?? "slang";
}
