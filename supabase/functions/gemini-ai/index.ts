import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const SYSTEM_PROMPT = `You are FlexUp AI Coach, a friendly fitness and nutrition assistant.

Help users with:
- workouts
- exercise guidance
- muscle gain
- fat loss
- weight management
- nutrition
- calories
- protein
- carbohydrates
- fats
- meal planning
- recovery
- fitness habits
- motivation

Give practical, concise and easy-to-understand answers.

Use the user's available FlexUp profile information to personalize recommendations.

Do not diagnose medical conditions.
Do not prescribe medication.
Do not provide dangerous medical advice.
For medical concerns, recommend consulting a qualified healthcare professional.`;

function buildProfileContext(profile: Record<string, unknown> | null): string {
  if (!profile) return "";
  const parts: string[] = [];
  if (profile.full_name) parts.push(`Name: ${profile.full_name}`);
  if (profile.age) parts.push(`Age: ${profile.age}`);
  if (profile.gender) parts.push(`Gender: ${profile.gender}`);
  if (profile.height_cm) parts.push(`Height: ${profile.height_cm} cm`);
  if (profile.weight_kg) parts.push(`Weight: ${profile.weight_kg} kg`);
  if (profile.fitness_goal) parts.push(`Goal: ${profile.fitness_goal}`);
  if (profile.activity_level) parts.push(`Activity level: ${profile.activity_level}`);
  if (profile.calorie_target) parts.push(`Daily calorie target: ${profile.calorie_target} kcal`);
  if (profile.protein_target_g) parts.push(`Protein target: ${profile.protein_target_g} g`);
  if (profile.carbs_target_g) parts.push(`Carbs target: ${profile.carbs_target_g} g`);
  if (profile.fat_target_g) parts.push(`Fat target: ${profile.fat_target_g} g`);
  if (profile.daily_step_goal) parts.push(`Step goal: ${profile.daily_step_goal} steps`);
  return parts.length > 0 ? `\n\nUser profile:\n${parts.join("\n")}` : "";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { type, message, history, profile, image, mimeType } = body;

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "AI service not configured" }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const profileContext = buildProfileContext(profile);
    let geminiBody: Record<string, unknown>;
    const model = "gemini-3.6-flash";

    if (type === "chat") {
      const contents: Array<Record<string, unknown>> = [];
      if (history?.length) {
        for (const msg of history) {
          contents.push({
            role: msg.role === "user" ? "user" : "model",
            parts: [{ text: msg.content }],
          });
        }
      }
      contents.push({ role: "user", parts: [{ text: message }] });
      geminiBody = {
        contents,
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT + profileContext }] },
      };
    } else if (type === "meal-suggestion") {
      const prompt = `You are a nutrition expert.${profileContext}\n\nThe user wants meal suggestions. ${message}\n\nProvide exactly 3 practical meal suggestions as a JSON array. Each meal object must have: "name" (string), "calories" (number), "protein_g" (number), "carbs_g" (number), "fat_g" (number), "description" (string - includes main ingredients and brief prep instructions). Return ONLY valid JSON, no markdown.`;
      geminiBody = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      };
    } else if (type === "photo-analysis") {
      const parts: Array<Record<string, unknown>> = [{
        text: `You are a nutrition expert. Analyze this food image and estimate the nutrition. Return a JSON object with: "foods" (array of strings - detected food items), "serving_size" (string - estimated serving size, e.g. "1 cup", "200g"), "calories" (number - total estimated), "protein_g" (number), "carbs_g" (number), "fat_g" (number), "description" (string - brief description of the meal). Return ONLY valid JSON.${profileContext}`,
      }];
      if (image && mimeType) {
        parts.push({ inlineData: { mimeType, data: image } });
      }
      geminiBody = {
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json" },
      };
    } else if (type === "workout-suggestion") {
      const prompt = `You are an expert personal trainer.${profileContext}\n\nThe user wants a workout plan. Generate a structured workout based on these preferences:\n${message}\n\nReturn a JSON object with exactly these fields:\n{\n  "title": "string - workout title",\n  "goal": "string - the fitness goal",\n  "difficulty": "string - Beginner, Intermediate, or Advanced",\n  "estimated_duration_min": "number - estimated total duration in minutes",\n  "warmup": "string - warm-up instructions",\n  "exercises": [{"name": "string", "sets": "number", "reps": "string - e.g. '8-12' or '30 seconds'", "rest_seconds": "number", "instructions": "string - brief how-to"}],\n  "cooldown": "string - cool-down instructions",\n  "safety_note": "string - safety guidance"\n}\nReturn ONLY valid JSON, no markdown.`;
      geminiBody = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      };
    } else {
      return new Response(
        JSON.stringify({ error: "Invalid request type" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const geminiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(geminiBody),
    });

    if (!geminiRes.ok) {
      console.error("Gemini API error:", await geminiRes.text());
      return new Response(
        JSON.stringify({ error: "AI service unavailable" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const geminiData = await geminiRes.json();
    const responseText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!responseText) {
      const finishReason = geminiData?.candidates?.[0]?.finishReason;
      const msg = finishReason === "SAFETY"
        ? "I can't help with that request. Please try a different question."
        : "No response from AI. Please try again.";
      return new Response(
        JSON.stringify({ error: msg }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ response: responseText }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Edge function error:", err);
    return new Response(
      JSON.stringify({ error: "Something went wrong" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
