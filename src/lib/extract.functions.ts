import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { nextAiRenewalDate, normalizeFinca } from "./replanteo";

const PROMPT = `Eres un asistente de replanteos FTTH. Recibes la imagen de un plano.
Extrae:
- "pon": el nombre/código del PON de la cabecera o cajetín, SIN el texto "hoja X de Y".
- "poblacion": la población/municipio de la cabecera.
- "fincas": TODAS las fincas marcadas en el plano, cada una con "tipoVia" (tipo de vía como CALLE, AVDA, PLAZA, PASEO, etc., o vacío si no aparece), "nombreVia" (nombre de la calle sin el tipo de vía), "calle" (tipo de vía + nombre de la calle) y "numero" (número de portal/finca). Si la misma calle y número aparece varias veces en este plano, inclúyela tantas veces como aparezca.
  Para cada finca incluye también "x" e "y": coordenadas numéricas de 0 a 100 con el centro de la finca en la imagen (si no puede localizarse la parcela, usa el centro de su etiqueta). "x" va de izquierda (0) a derecha (100) e "y" de arriba (0) a abajo (100). No uses la posición del cajetín ni inventes coordenadas si no puedes localizar la finca.
  Devuelve el array de fincas ordenado en sentido horario alrededor del centro del plano, empezando por la finca situada más arriba (parte superior), y continuando hacia la derecha, abajo y la izquierda. No uses orden alfabético ni numérico.
- "ctos": TODAS las CTO marcadas en el plano en orden de lectura, cada una con "numero" (código/número exacto del plano), "tipo" (tipo de CTO indicado en la etiqueta o leyenda) y "ubicacion" (dirección donde está instalada: tipo de vía, nombre y número de portal si aparecen). Asocia la dirección a la CTO concreta, no a una finca cercana sin evidencia. Si el tipo o la dirección no se pueden determinar, deja ese campo vacío; no inventes datos.
Responde SOLO con JSON: {"pon":"","poblacion":"","fincas":[{"tipoVia":"","nombreVia":"","calle":"","numero":"","x":50,"y":10}],"ctos":[{"numero":"","tipo":"","ubicacion":""}]}`;

const Out = z.object({
  pon: z.string().catch(""),
  poblacion: z.string().catch(""),
  fincas: z
    .array(
      z.object({
        tipoVia: z.coerce.string().catch(""),
        nombreVia: z.coerce.string().catch(""),
        calle: z.coerce.string().catch(""),
        numero: z.coerce.string(),
        x: z.coerce.number().min(0).max(100).optional().catch(undefined),
        y: z.coerce.number().min(0).max(100).optional().catch(undefined),
      }),
    )
    .catch([]),
  ctos: z.array(z.union([
    z.string(),
    z.object({
      numero: z.coerce.string(),
      tipo: z.coerce.string().catch(""),
      ubicacion: z.coerce.string().catch(""),
    }),
  ])).catch([]),
});

export const extractPage = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ image: z.string().startsWith("data:image/").max(12_000_000), page: z.number().int().min(1) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { GatewayError, PaymentRequiredError, generateChatCompletion } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateChatCompletion({
        model: "openai/gpt-6-astra",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: PROMPT },
              { type: "image_url", image_url: { url: data.image } },
            ],
          },
        ],
      });
      const text = String(res.choices?.[0]?.message?.content ?? "");
      const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
      const parsed = Out.parse(JSON.parse(json || "{}"));
      return {
        page: data.page,
        pon: parsed.pon,
        poblacion: parsed.poblacion,
        fincas: parsed.fincas.map(normalizeFinca),
        ctos: parsed.ctos,
        error: null as string | null,
        errorCode: null as "credits_exhausted" | "read_failed" | null,
        renewalDate: null as string | null,
      };
    } catch (e) {
      console.error("extractPage failed", e);
      const isCreditsExhausted =
        e instanceof PaymentRequiredError ||
        (e instanceof GatewayError && (e.code === "payment_required" || e.httpStatus === 402));
      if (isCreditsExhausted) {
        return {
          page: data.page,
          pon: "",
          poblacion: "",
          fincas: [],
          ctos: [],
          error: "Créditos de IA agotados",
          errorCode: "credits_exhausted" as const,
          renewalDate: nextAiRenewalDate(),
        };
      }
      return {
        page: data.page,
        pon: "",
        poblacion: "",
        fincas: [],
        ctos: [],
        error: "No se pudo leer esta página",
        errorCode: "read_failed" as const,
        renewalDate: null as string | null,
      };
    }
  });
