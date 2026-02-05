'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Fab, Drawer, Box, Typography, TextField, IconButton } from '@mui/material';
import { motion, AnimatePresence } from 'framer-motion';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import { usePathname } from 'next/navigation';
import { useStudio } from '@/context/StudioContext';
import { api } from '@/lib/apiClient';

const fabVariants = {
  hidden: { scale: 0, y: 50, opacity: 0 },
  visible: {
    scale: 1,
    y: 0,
    opacity: 1,
    transition: { type: 'spring', stiffness: 260, damping: 20, delay: 0.5 },
  },
};

type ChatRole = 'user' | 'assistant';

type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  createdAt: Date;
};

function makeId(prefix = 'msg') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

function normalize(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/[?!.]+$/g, '')
    .replace(/\s+/g, ' ');
}

function formatTime(d: Date) {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export default function Assistant() {
  const pathname = usePathname();
  const studio = useStudio();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: makeId('assistant'),
      role: 'assistant',
      text: 'Ready to help you build.',
      createdAt: new Date(),
    },
  ]);

  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const typingDelayTimerRef = useRef<number | null>(null);
  const streamTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    return () => {
      if (typingDelayTimerRef.current) window.clearTimeout(typingDelayTimerRef.current);
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    };
  }, []);

  const scripted = useMemo(() => {
    const a1 =
      `Start with the minimum data your explorer and APIs need to work cleanly.\n\n` +
      `A strong order is:\n` +
      `1) A User/Account entity (identity + access scope)\n` +
      `2) Your core Record/Asset entity (the main thing your app stores and queries)\n` +
      `3) An Audit/Event entity (who did what + when) so actions are traceable\n\n` +
      `Keep the first pass small. Once relationships and actions are clear, you can expand fields confidently without rework.`;

    const a2 =
      `If permissions are more than just one simple flag, use Roles as a separate entity.\n\n` +
      `Recommended structure:\n` +
      `• User ↔ Role (many-to-many) using a join like UserRole\n` +
      `• Role contains either permission flags or a JSON policy\n\n` +
      `If it is truly just one boolean like isAdmin, then a field on User is fine. The moment you have multiple permission types, use Roles.`;

    const a3 =
      `These switches control what gets generated and how it behaves:\n\n` +
      `• API exposed: included in generated endpoints\n` +
      `• On-chain: treated as chain-backed state\n` +
      `• Immutable: once written, update actions should not modify it\n\n` +
      `Practical rule:\n` +
      `• IDs, timestamps, audit facts → Immutable\n` +
      `• only fields that must be verifiable → On-chain\n` +
      `• derived/display fields → keep off-chain`;

    const match = (user: string) => {
      const t = normalize(user);

      if ((t.includes('fields') || t.includes('fields tab')) && (t.includes('start') || t.includes('first'))) return a1;
      if (t.includes('permission') || t.includes('role')) return a2;
      if ((t.includes('api') || t.includes('on-chain') || t.includes('immutable')) && t.includes('deploy')) return a3;

      return null;
    };

    return {
      match,
      fallback: `I can help with Fields, Relationships, and Logic & Actions. Ask me what to create next, how to model permissions, or what the field options change on deploy.`,
    };
  }, []);

  function streamAssistantMessage(fullText: string) {
    const msgId = makeId('assistant');
    const createdAt = new Date();

    setMessages((prev) => [...prev, { id: msgId, role: 'assistant', text: '', createdAt }]);

    let i = 0;
    const minDelay = 14;
    const maxDelay = 26;

    const tick = () => {
      const chunkSize = Math.random() < 0.85 ? 1 : 2;
      const next = fullText.slice(i, i + chunkSize);
      i += chunkSize;

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, text: m.text + next } : m))
      );

      if (i >= fullText.length) {
        if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
        setIsTyping(false);
      }
    };

    streamTimerRef.current = window.setInterval(
      tick,
      Math.floor(minDelay + Math.random() * (maxDelay - minDelay))
    );
  }

  function buildStudioSnapshot() {
    const stepFromUrl = (() => {
      const m = pathname?.match(/\/studio\/(step\d+)/i);
      return m?.[1] || pathname || 'unknown';
    })();

    return {
      currentRoute: pathname,
      currentStep: stepFromUrl,
      studioState: {
        projectId: studio.projectId,
        slug: studio.slug,
        projectType: studio.projectType,
        templateId: studio.templateId,
        workspaceId: studio.workspaceId,
        selectedModules: studio.selectedModules,
        appMetadata: studio.appMetadata,
        networkConfig: studio.networkConfig,
        appGoal: studio.appGoal,
      },
    };
  }

  function loadProjectMemoryKey() {
    const id = studio.projectId || studio.slug || 'local';
    return `ceruleai:memory:${id}`;
  }

  function readProjectMemory() {
    try {
      const k = loadProjectMemoryKey();
      const raw = localStorage.getItem(k);
      if (!raw) return {};
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  function writeProjectMemory(next: any) {
    try {
      const k = loadProjectMemoryKey();
      localStorage.setItem(k, JSON.stringify(next));
    } catch {}
  }

  function buildProjectMemory() {
    const prev = readProjectMemory();

    const next = {
      ...prev,
      projectId: studio.projectId,
      slug: studio.slug,
      projectType: studio.projectType,
      templateId: studio.templateId,
      selectedModules: studio.selectedModules,
      appMetadata: studio.appMetadata,
      networkConfig: studio.networkConfig,
      appGoal: studio.appGoal,
      updatedAt: new Date().toISOString(),
    };

    writeProjectMemory(next);
    return next;
  }

  function toHistoryPayload(msgs: ChatMessage[]) {
    const budget = 12000;
    const out: { role: 'user' | 'assistant'; text: string }[] = [];
    let used = 0;

    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      const line = `${m.role}:${m.text}\n`;
      if (used + line.length > budget) break;
      out.unshift({ role: m.role, text: m.text });
      used += line.length;
    }
    return out;
  }

  async function getRealAIResponse(userText: string) {
    const studioSnapshot = buildStudioSnapshot();
    const projectMemory = buildProjectMemory();
    const history = toHistoryPayload(messages);

    const res = await api<{ reply: string }>(`/api/ceruleai`, {
      method: 'POST',
      body: JSON.stringify({
        message: userText,
        history,
        studioSnapshot,
        projectMemory,
      }),
    });

    return res.reply || 'I couldn’t generate a response right now.';
  }

  async function handleSend() {
    const text = input.trim();
    if (!text) return;

    setInput('');

    const userMsg: ChatMessage = {
      id: makeId('user'),
      role: 'user',
      text,
      createdAt: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    const baseDelay = 450 + Math.floor(Math.random() * 350);

    typingDelayTimerRef.current = window.setTimeout(async () => {
      try {
        const answer = await getRealAIResponse(text);
        streamAssistantMessage(answer);
      } catch (e: any) {
        setIsTyping(false);
        streamAssistantMessage(
          typeof e?.message === 'string'
            ? `Something went wrong: ${e.message}`
            : 'Something went wrong while generating the response.'
        );
      }
    }, baseDelay);
  }

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.div
            variants={fabVariants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            style={{ position: 'fixed', bottom: 32, right: 32, zIndex: 1301 }}
          >
            <Fab color="primary" aria-label="ai assistant" onClick={() => setOpen(true)}>
              <SmartToyIcon />
            </Fab>
          </motion.div>
        )}
      </AnimatePresence>

      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        PaperProps={{
          sx: {
            width: { xs: '90%', sm: 400 },
            border: 'none',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            backgroundColor: (theme) => theme.palette.background.paper,
            backgroundImage: (theme) =>
              theme.palette.mode === 'dark'
                ? 'linear-gradient(rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.05))'
                : 'none',
          },
        }}
      >
        <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">CeruleAI Assistant</Typography>
            <IconButton onClick={() => setOpen(false)}>
              <CloseIcon />
            </IconButton>
          </Box>

          <Box
            ref={scrollRef}
            sx={{
              flexGrow: 1,
              overflowY: 'auto',
              pr: 0.5,
            }}
          >
            {messages.map((m) => {
              const isUser = m.role === 'user';
              return (
                <Box
                  key={m.id}
                  sx={{
                    display: 'flex',
                    justifyContent: isUser ? 'flex-end' : 'flex-start',
                    mb: 1.25,
                  }}
                >
                  <Box
                    sx={{
                      maxWidth: '92%',
                      px: 1.5,
                      py: 1.25,
                      borderRadius: 2,
                      bgcolor: (theme) =>
                        isUser
                          ? theme.palette.mode === 'dark'
                            ? 'rgba(59, 130, 246, 0.18)'
                            : 'rgba(25, 118, 210, 0.12)'
                          : theme.palette.mode === 'dark'
                            ? 'rgba(255,255,255,0.06)'
                            : 'rgba(0,0,0,0.04)',
                      border: (theme) =>
                        theme.palette.mode === 'dark'
                          ? '1px solid rgba(255,255,255,0.10)'
                          : '1px solid rgba(0,0,0,0.08)',
                      color: 'text.primary',
                      whiteSpace: 'pre-line',
                    }}
                  >
                    <Typography variant="body2" sx={{ lineHeight: 1.5 }}>
                      {m.text}
                    </Typography>
                    <Typography variant="caption" sx={{ opacity: 0.55, display: 'block', mt: 0.5 }}>
                      {formatTime(m.createdAt)}
                    </Typography>
                  </Box>
                </Box>
              );
            })}

            {isTyping && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-start', mb: 1.25 }}>
                <Box
                  sx={{
                    px: 1.5,
                    py: 1.25,
                    borderRadius: 2,
                    bgcolor: (theme) =>
                      theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                    border: (theme) =>
                      theme.palette.mode === 'dark'
                        ? '1px solid rgba(255,255,255,0.10)'
                        : '1px solid rgba(0,0,0,0.08)',
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                      '@keyframes dotBlink': {
                        '0%': { opacity: 0.25, transform: 'translateY(0px)' },
                        '20%': { opacity: 1, transform: 'translateY(-1px)' },
                        '40%': { opacity: 0.25, transform: 'translateY(0px)' },
                        '100%': { opacity: 0.25 },
                      },
                    }}
                  >
                    <Typography variant="body2" sx={{ opacity: 0.75 }}>
                      CeruleAI is typing
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      <Box sx={{ width: 6, height: 6, borderRadius: 999, bgcolor: 'text.primary', opacity: 0.7, animation: 'dotBlink 1.1s infinite' }} />
                      <Box sx={{ width: 6, height: 6, borderRadius: 999, bgcolor: 'text.primary', opacity: 0.7, animation: 'dotBlink 1.1s infinite', animationDelay: '0.18s' }} />
                      <Box sx={{ width: 6, height: 6, borderRadius: 999, bgcolor: 'text.primary', opacity: 0.7, animation: 'dotBlink 1.1s infinite', animationDelay: '0.36s' }} />
                    </Box>
                  </Box>
                </Box>
              </Box>
            )}
          </Box>

          <Box
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            sx={{ display: 'flex', gap: 1, mt: 2 }}
          >
            <TextField
              fullWidth
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask me anything..."
              size="small"
              disabled={isTyping}
            />
            <IconButton color="primary" type="submit" disabled={isTyping}>
              <SendIcon />
            </IconButton>
          </Box>
        </Box>
      </Drawer>
    </>
  );
}
