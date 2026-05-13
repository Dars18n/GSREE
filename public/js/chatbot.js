/**
 * GSREE - AI Chatbot Controller
 * Handles chatbot UI interactions & Gemini API communication
 */

(function () {
  const API_BASE = 'http://localhost:3000/api';
  const SESSION_ID = 'session_' + Math.random().toString(36).substring(2, 10);

  // DOM Elements
  const widget = document.getElementById('chatbot-widget');
  const toggle = document.getElementById('chatbot-toggle');
  const window_ = document.getElementById('chatbot-window');
  const messages = document.getElementById('chatbot-messages');
  const form = document.getElementById('chatbot-form');
  const input = document.getElementById('chatbot-input');
  const sendBtn = document.getElementById('chatbot-send');
  const clearBtn = document.getElementById('chatbot-clear');
  const minimizeBtn = document.getElementById('chatbot-minimize');
  const suggestionsContainer = document.getElementById('chatbot-suggestions');
  const badge = document.getElementById('chatbot-badge');
  const iconOpen = widget?.querySelector('.chatbot-icon-open');
  const iconClose = widget?.querySelector('.chatbot-icon-close');

  let isOpen = false;
  let isProcessing = false;

  // ========================================
  // INITIALIZATION
  // ========================================
  function init() {
    if (!widget) return;

    // Toggle chatbot
    toggle?.addEventListener('click', toggleChat);

    // Minimize
    minimizeBtn?.addEventListener('click', toggleChat);

    // Send message
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      sendMessage();
    });

    // Clear chat
    clearBtn?.addEventListener('click', clearChat);

    // Suggestion chips
    suggestionsContainer?.querySelectorAll('.suggestion-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const msg = chip.getAttribute('data-msg');
        if (msg) {
          input.value = msg;
          sendMessage();
        }
      });
    });

    // Enable/disable send button based on input
    input?.addEventListener('input', () => {
      sendBtn.disabled = !input.value.trim();
    });

    // Initialize send button as disabled
    if (sendBtn) sendBtn.disabled = true;

    // Keyboard shortcut: Ctrl+Shift+C to toggle chatbot
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'C') {
        e.preventDefault();
        toggleChat();
      }
    });
  }

  // ========================================
  // TOGGLE CHAT WINDOW
  // ========================================
  function toggleChat() {
    isOpen = !isOpen;

    if (isOpen) {
      window_.style.display = 'flex';
      toggle.classList.add('active');
      iconOpen.style.display = 'none';
      iconClose.style.display = 'block';
      badge.style.display = 'none';
      input?.focus();
      scrollToBottom();
    } else {
      window_.style.display = 'none';
      toggle.classList.remove('active');
      iconOpen.style.display = 'block';
      iconClose.style.display = 'none';
    }

    // Re-render icons after show/hide swap
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ========================================
  // SEND MESSAGE
  // ========================================
  async function sendMessage() {
    const text = input?.value?.trim();
    if (!text || isProcessing) return;

    // Add user message
    appendMessage('user', text);
    input.value = '';
    sendBtn.disabled = true;

    // Hide suggestions after first message
    if (suggestionsContainer) {
      suggestionsContainer.style.display = 'none';
    }

    // Show typing indicator
    const typingEl = showTypingIndicator();

    isProcessing = true;

    try {
      // Build context about current analysis
      const context = buildAnalysisContext();
      const fullMessage = context ? `${text}\n\n[Current Analysis Context: ${context}]` : text;

      const response = await fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: fullMessage,
          sessionId: SESSION_ID
        })
      });

      const data = await response.json();

      // Remove typing indicator
      typingEl?.remove();

      if (data.success && data.reply) {
        appendMessage('bot', data.reply);
      } else if (data.reply) {
        // Server returned an error with a helpful message
        appendMessage('bot', data.reply);
      } else if (data.error) {
        appendMessage('error', data.error);
      }

    } catch (error) {
      typingEl?.remove();
      console.error('Chat error:', error);
      appendMessage('error', 'Unable to reach the server. Make sure the server is running on localhost:3000.');
    } finally {
      isProcessing = false;
    }
  }

  // ========================================
  // BUILD ANALYSIS CONTEXT
  // ========================================
  function buildAnalysisContext() {
    // Check if there are current analysis results available
    if (typeof currentResults !== 'undefined' && currentResults) {
      const summary = currentResults.summary || {};
      const parts = [];

      if (summary.riskScore !== undefined) parts.push(`Risk Score: ${summary.riskScore.toFixed(1)}/100`);
      if (summary.riskLevel) parts.push(`Risk Level: ${summary.riskLevel.toUpperCase()}`);
      if (summary.predictedFinalCrack) parts.push(`Predicted Final Crack: ${summary.predictedFinalCrack.toFixed(2)}mm`);
      if (summary.currentCollapseProb !== undefined) parts.push(`Current Collapse Probability: ${summary.currentCollapseProb.toFixed(1)}%`);
      if (summary.characteristicLife) parts.push(`Characteristic Life: ${summary.characteristicLife.toFixed(0)} years`);
      if (summary.weatherSeverity) parts.push(`Weather Severity: ${summary.weatherSeverity}`);
      if (summary.topRecommendation) parts.push(`Top Recommendation: ${summary.topRecommendation}`);

      return parts.join(', ');
    }
    return '';
  }

  // ========================================
  // APPEND MESSAGE TO CHAT
  // ========================================
  function appendMessage(type, content) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message ${type}`;

    const avatarIcon = type === 'user' ? 'user' : (type === 'error' ? 'alert-circle' : 'bot');

    // Parse markdown-like formatting
    const formattedContent = formatMessage(content);

    messageDiv.innerHTML = `
      <div class="chat-message-avatar"><i data-lucide="${avatarIcon}"></i></div>
      <div class="chat-message-content">${formattedContent}</div>
    `;

    messages?.appendChild(messageDiv);
    scrollToBottom();

    // Re-render lucide icons
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ========================================
  // FORMAT MESSAGE (Basic Markdown)
  // ========================================
  function formatMessage(text) {
    if (!text) return '';

    // Escape HTML first
    let html = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Bold: **text** or __text__
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');

    // Italic: *text* or _text_
    html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');

    // Inline code: `code`
    html = html.replace(/`(.*?)`/g, '<code>$1</code>');

    // Bullet points: lines starting with - or *
    html = html.replace(/^[\-\*]\s+(.*)/gm, '<li>$1</li>');
    // Wrap consecutive <li> elements in <ul>
    html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');

    // Numbered lists: lines starting with number.
    html = html.replace(/^\d+\.\s+(.*)/gm, '<li>$1</li>');

    // Convert remaining line breaks to paragraphs
    const paragraphs = html.split(/\n\n+/);
    html = paragraphs
      .map(p => {
        p = p.trim();
        if (!p) return '';
        // Don't wrap if already contains block elements
        if (p.startsWith('<ul>') || p.startsWith('<ol>') || p.startsWith('<li>')) return p;
        // Replace single newlines with <br>
        p = p.replace(/\n/g, '<br>');
        return `<p>${p}</p>`;
      })
      .filter(p => p)
      .join('');

    return html || `<p>${text}</p>`;
  }

  // ========================================
  // TYPING INDICATOR
  // ========================================
  function showTypingIndicator() {
    const typingDiv = document.createElement('div');
    typingDiv.className = 'chat-message bot';
    typingDiv.id = 'typing-indicator';

    typingDiv.innerHTML = `
      <div class="chat-message-avatar"><i data-lucide="bot"></i></div>
      <div class="chat-message-content">
        <div class="typing-indicator">
          <span class="dot"></span>
          <span class="dot"></span>
          <span class="dot"></span>
        </div>
      </div>
    `;

    messages?.appendChild(typingDiv);
    scrollToBottom();

    if (typeof lucide !== 'undefined') lucide.createIcons();

    return typingDiv;
  }

  // ========================================
  // CLEAR CHAT
  // ========================================
  async function clearChat() {
    // Clear UI
    if (messages) {
      messages.innerHTML = `
        <div class="chat-message bot">
          <div class="chat-message-avatar"><i data-lucide="bot"></i></div>
          <div class="chat-message-content">
            <p>👋 Hi! I'm the <strong>GSREE Assistant</strong>. I can help you with:</p>
            <ul>
              <li>Understanding structural readings & risk scores</li>
              <li>What values to enter for dead load, live load, etc.</li>
              <li>Explaining Paris' Law, Weibull Distribution & more</li>
              <li>Building safety & reinforcement advice</li>
            </ul>
            <p>Ask me anything!</p>
          </div>
        </div>
      `;
    }

    // Show suggestions again
    if (suggestionsContainer) {
      suggestionsContainer.style.display = 'flex';
    }

    // Clear server session
    try {
      await fetch(`${API_BASE}/chat/${SESSION_ID}`, { method: 'DELETE' });
    } catch (e) {
      // Silent fail — session will just start fresh
    }

    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ========================================
  // SCROLL TO BOTTOM
  // ========================================
  function scrollToBottom() {
    if (messages) {
      setTimeout(() => {
        messages.scrollTop = messages.scrollHeight;
      }, 50);
    }
  }

  // ========================================
  // INIT ON DOM READY
  // ========================================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
