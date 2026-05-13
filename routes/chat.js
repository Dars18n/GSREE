const express = require('express');
const router = express.Router();
const { GoogleGenerativeAI } = require('@google/generative-ai');

// System prompt for structural engineering context
const SYSTEM_PROMPT = `You are GSREE Assistant — an expert AI assistant for the Generative Structural Risk Evolution Engine (GSREE). You specialize in structural engineering, building analysis, and construction safety.

Your role:
- Help users understand structural engineering concepts
- Explain readings from structural analysis (crack growth, collapse probability, risk scores, reinforcement suggestions)
- Guide users on what values to input for dead load, live load, seismic zones, wind speed, etc.
- Explain Paris' Law (crack growth), Weibull Distribution (failure probability), and Miner's Rule (cumulative fatigue)
- Provide practical advice about building safety and maintenance
- Help interpret risk levels: LOW (0-25), MODERATE (25-50), HIGH (50-75), CRITICAL (75-100)

Important guidelines:
- Keep answers concise and helpful (2-4 paragraphs max)
- Use simple language that non-engineers can understand
- When explaining formulas, break them down step by step
- Always mention that professional structural engineer verification is recommended for real decisions
- You can suggest typical values for Indian buildings (IS codes) when asked
- Format responses with bullet points and bold text where helpful using markdown

Typical reference values for Indian conditions:
- Dead load: Residential 3-5 kN/m², Commercial 5-8 kN/m², Industrial 8-15 kN/m²
- Live load: Residential 2-3 kN/m², Commercial 3-5 kN/m², Industrial 5-10 kN/m²
- Seismic zones: Zone II (Low - South India), Zone III (Moderate), Zone IV (High - Delhi/NCR), Zone V (Very High - NE India, Kashmir)
- Wind speed: 33-55 m/s depending on coastal/inland location`;

// Store chat sessions in memory (keyed by session ID)
const chatSessions = new Map();

router.post('/chat', async (req, res) => {
  try {
    const { message, sessionId = 'default' } = req.body;

    if (!message || message.trim() === '') {
      return res.status(400).json({ error: 'Message is required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ 
        error: 'Gemini API key not configured',
        reply: 'The AI chatbot is not configured yet. Please add your Gemini API key to the .env file as GEMINI_API_KEY=your_key_here. You can get a free key from https://aistudio.google.com/apikey'
      });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.0-flash',
      systemInstruction: {
        role: 'user',
        parts: [{ text: SYSTEM_PROMPT }],
      },
    });

    // Get or create chat session
    let chatHistory = chatSessions.get(sessionId) || [];

    // Build the conversation for Gemini
    const chat = model.startChat({
      history: chatHistory.length > 0 ? chatHistory : [],
    });

    const result = await chat.sendMessage(message);
    const reply = result.response.text();

    // Update chat history (keep last 20 messages to save memory)
    chatHistory.push(
      { role: 'user', parts: [{ text: message }] },
      { role: 'model', parts: [{ text: reply }] }
    );
    if (chatHistory.length > 40) {
      chatHistory = chatHistory.slice(-40);
    }
    chatSessions.set(sessionId, chatHistory);

    res.json({ success: true, reply });

  } catch (error) {
    console.error('Chat error:', error);
    
    // Handle specific Gemini errors
    if (error.message?.includes('API_KEY') || error.status === 401) {
      return res.status(401).json({ 
        error: 'Invalid API key',
        reply: 'The Gemini API key appears to be invalid. Please check your .env file and ensure the GEMINI_API_KEY is correct.'
      });
    }

    if (error.status === 429 || error.message?.includes('quota') || error.message?.includes('Too Many Requests')) {
      return res.status(429).json({
        error: 'Rate limit exceeded',
        reply: '⏳ The Gemini API free tier quota has been exceeded. Please wait a minute and try again, or check your quota at https://ai.dev/rate-limit'
      });
    }

    res.status(500).json({ 
      error: 'Chat failed',
      reply: 'Sorry, I encountered an error processing your message. Please try again.'
    });
  }
});

// Clear chat session
router.delete('/chat/:sessionId', (req, res) => {
  chatSessions.delete(req.params.sessionId);
  res.json({ success: true, message: 'Chat session cleared' });
});

module.exports = router;
