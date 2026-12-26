import { describe, expect, it, vi } from "vitest";
import { ask, askGemini, checked, MODELS, readReply, requestBody, type Heard } from "../lib/ask";
import { matchStation } from "../lib/station-search";

const said = (over: Partial<Heard> = {}): Heard => ({
  heard: "",
  from: "",
  fromCode: "",
  to: "",
  toCode: "",
  train: "",
  date: "",
  trainTime: "",
  time: "",
  ...over,
});

describe("tell us what happened", () => {
  it("asks Gemini for JSON without keeping the words", () => {
    const body = requestBody({ text: "Udalguri to Guwahati" }, "2026-12-26", "09:00");
    expect(body.store).toBe(false);
    expect(body.response_format.mime_type).toBe("application/json");
    expect(JSON.stringify(body.input)).toContain("Udalguri to Guwahati");
    const audio = requestBody({ audio: "QUJD", mime: "audio/webm" }, "2026-12-26", "09:00");
    expect(audio.input[1]).toEqual({ type: "audio", data: "QUJD", mime_type: "audio/webm" });
  });

  it("moves down from the best model until one answers", async () => {
    const reply = { steps: [{ type: "model_output", content: [{ type: "text", text: '{"from":"Udalguri"}' }] }] };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockRejectedValueOnce(new DOMException("slow", "TimeoutError"))
      .mockResolvedValueOnce(Response.json(reply));
    vi.stubGlobal("fetch", fetchMock);
    await expect(askGemini({ text: "hi" }, "2026-12-26", "09:00")).resolves.toMatchObject({ from: "Udalguri" });
    const tried = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).model);
    expect(tried).toEqual(MODELS.slice(0, 3));

    // The two that failed now wait at the back of the line.
    const next = vi.fn().mockResolvedValueOnce(Response.json(reply));
    vi.stubGlobal("fetch", next);
    await askGemini({ text: "hi" }, "2026-12-26", "09:00");
    expect(JSON.parse(next.mock.calls[0][1].body).model).toBe(MODELS[2]);

    const refused = vi.fn().mockResolvedValue(new Response("", { status: 403 }));
    vi.stubGlobal("fetch", refused);
    await expect(askGemini({ text: "hi" }, "2026-12-26", "09:00")).rejects.toThrow("403");
    expect(refused).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("reads the model's answer from its steps", () => {
    const reply = {
      steps: [
        { type: "thought" },
        { type: "model_output", content: [{ type: "text", text: '{"from":" Udalguri ","to":5}' }] },
      ],
    };
    expect(readReply(reply)).toMatchObject({ from: "Udalguri", to: "", train: "" });
    expect(() => readReply({ steps: [] })).toThrow();
  });

  it("drops a train number the passenger never said", () => {
    const invented = said({ train: "15816" });
    expect(checked(invented, "I missed the Intercity", "2026-12-26").train).toBe("");
    expect(checked(invented, "I missed 15816", "2026-12-26").train).toBe("15816");
    expect(checked(said({ train: "15816", heard: "१५८१६ छूट गई" }), "", "2026-12-26").train).toBe("15816");
    expect(checked(said({ train: "15816", heard: "1 5 8 1 6" }), "", "2026-12-26").train).toBe("15816");
  });

  it("keeps only a sensible date and time", () => {
    expect(checked(said({ date: "2026-12-27", time: "09:30" }), "", "2026-12-26")).toMatchObject({
      date: "2026-12-27",
      time: "09:30",
    });
    expect(checked(said({ date: "2020-01-01", time: "25:00" }), "", "2026-12-26")).toMatchObject({
      date: "",
      time: "",
    });
  });

  it("asks Groq when Gemini cannot answer", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g");
    vi.stubEnv("GROQ_API_KEY", "q");
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      if (url.includes("googleapis")) return new Response("", { status: 403 });
      if (url.endsWith("/audio/transcriptions")) return Response.json({ text: "Udalguri to Guwahati" });
      expect(String(init.body)).toContain("Udalguri to Guwahati");
      return Response.json({ choices: [{ message: { content: '{"from":"Udalguri","heard":"copy"}' } }] });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(ask({ audio: "QUJD", mime: "audio/webm" }, "2026-12-26", "09:00")).resolves.toMatchObject({
      from: "Udalguri",
      heard: "Udalguri to Guwahati",
    });
    expect(fetchMock.mock.calls.map(([url]) => new URL(url).host)).toEqual([
      "generativelanguage.googleapis.com",
      "api.groq.com",
      "api.groq.com",
    ]);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("does not take the train’s time as the time they arrive", () => {
    expect(checked(said({ trainTime: "07:00", time: "07:00" }), "", "2026-12-26").time).toBe("");
    expect(checked(said({ trainTime: "07:00", time: "09:30" }), "", "2026-12-26").time).toBe("09:30");
  });

  it("matches names to stations, major ones first", () => {
    const list = [
      { code: "PNC", name: "Patna Saheb" },
      { code: "PNBE", name: "Patna Junction" },
      { code: "ULG", name: "Udalguri" },
    ];
    const major = [{ code: "PNBE", name: "Patna" }];
    expect(matchStation(list, major, "patna")?.code).toBe("PNBE");
    expect(matchStation(list, major, "Udalguri station")?.code).toBe("ULG");
    expect(matchStation(list, major, "Udal")?.code).toBe("ULG");
    expect(matchStation(list, major, "Home", "ulg")?.code).toBe("ULG");
    expect(matchStation(list, major, "Nowhere", "ZZZ")).toBeUndefined();
    expect(matchStation(list, major, "")).toBeUndefined();
  });
});
