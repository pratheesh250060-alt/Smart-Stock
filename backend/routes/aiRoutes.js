import express from "express";
import { askGemini } from "../services/aiService.js";

const router = express.Router();

router.post("/ask", async (req, res) => {
  try {
    const { prompt } = req.body;

    const answer = await askGemini(prompt);

    res.json({
      success: true,
      answer: answer,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

export default router;
