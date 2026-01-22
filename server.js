import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

/* -------------------------------------------------- */
/* 1. STREAM SUMMARY + PERCENTAGES                    */
/* -------------------------------------------------- */
app.post("/analyze", async (req, res) => {
  try {
    const { comments = [] } = req.body;
    const SAMPLE = comments.slice(0, 80);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const stream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      stream: true,
      temperature: 0.3,
      messages: [{
        role: "user",
        content: `
You are a professional YouTube comment sentiment analyst.

First output sentiment percentages:
<p>Positive: <strong>[number]%</strong></p>
<p>Negative: <strong>[number]%</strong></p>
<p>Neutral: <strong>[number]%</strong></p>

<h2>Sentiment Summary</h2>
<p>[sammarize the comment sentiments]</p>


FORMATTING RULES:
1. Use HTML tags only.Allowed HTML tags: <h2>, <p>, <ul>, <li>, <strong>. Do not use any other tags.
2. Every section title MUST be wrapped in <h2> tags.
3. Every list item MUST be wrapped in <li> tags.

Follow this exact structure:

<h2>Actionable Insight for the Creator</h2>
Provide some actionable insights that help the creator decide what to clarify, improve, or reconsider in future content.this is strictly based on audience reactions in the comments.

<h2>Top Positive Feedbacks</h2>
<ul>
  <li>[Point 1]</li>
  <li>[Point 2]</li>
  <li>[Point 3]</li>
</ul>

<h2>Main Concerns</h2>
<ul>
  <li>[Point 1]</li>
  <li>[Point 2]</li>
  <li>[Point 3]</li>
</ul>

COMMENTS:
${SAMPLE.join("\n")}
`
      }]
    });

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content;
      if (token) {
        res.write(token);
      }
    }

    res.end();
  } catch (err) {
    console.error("Analyze error:", err);
    res.end();
  }
});

/* -------------------------------------------------- */
/* 2. FOLLOW-UP QUESTIONS (STRICT JSON, NO STREAM)    */
/* -------------------------------------------------- */
app.post("/followup-questions", async (req, res) => {
  try {
    const { comments = [] } = req.body;
    const SAMPLE = comments.slice(0, 80);

    const result = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages: [{
        role: "user",
        content: `
From these YouTube comments, generate 4 FOLLOW-UP QUESTIONS
that would be helpful for the creator understand audience. questions are for creator about comments written by viewers

Return ONLY valid JSON in this exact format:

{
  "questions": [
    "string",
    "string",
    "string",
    "string"
  ]
}

COMMENTS:
${SAMPLE.join("\n")}
`
      }]
    });

    const raw = result.choices[0].message.content;
    const json = JSON.parse(raw.match(/\{[\s\S]*\}/)[0]);

    res.json(json);
  } catch (err) {
    console.error("Follow-up JSON error:", err);
    res.status(500).json({ questions: [] });
  }
});

/* -------------------------------------------------- */
/* 3. STREAM ANSWER FOR CLICKED QUESTION              */
/* -------------------------------------------------- */
app.post("/followup-answer", async (req, res) => {
  try {
    const { comments = [], question } = req.body;
    const SAMPLE = comments.slice(0, 80);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const stream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      stream: true,
      temperature: 0.3,
      messages: [{
        role: "user",
        content: `
Answer this question using the YouTube comments context.dont make the answer too lengthier.
Use plain text.

QUESTION:
${question}

COMMENTS:
${SAMPLE.join("\n")}
`
      }]
    });

    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content;
      if (token) {
        res.write(token);
      }
    }

    res.end();
  } catch (err) {
    console.error("Follow-up answer error:", err);
    res.end();
  }
});

app.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});