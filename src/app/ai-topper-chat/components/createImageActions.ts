import { getImageRequestOptions } from './imageRequest';

import type { ChatMessage } from './AITopperChatScreen';
import { saveChatSession, saveChatTranscript } from '@/lib/chatHistory';
import { addGeneratedAsset } from '@/lib/library';
import { toast } from 'sonner';

import { type useChatWorkspace, createMessageId } from './useChatWorkspace';
export function createImageActions(workspace: ReturnType<typeof useChatWorkspace>) {
  const {
    messages,
    setMessages,
    mode,
    selectedContext,
    setInputValue,
    isStreaming,
    setIsStreaming,
    setHeavyLoading,
    isStudyMode,
    enhanceImagePrompts,
    isGuest,
    handleConnectOpenRouter,
    pendingQuestionScrollRef,
    sessionIdRef,
  } = workspace;
  // ── Image Generation ──────────────────────────────────────────────────────

  const handleImageSend = async (
    prompt: string,
    referenceImageUrl?: string,
    referencePrompt?: string,
    referenceAspectRatio?: string,
    shouldEnhancePrompt = enhanceImagePrompts,
    referenceStyle?: string
  ) => {
    if (!prompt.trim() || isStreaming) return;
    const imageRequest = getImageRequestOptions(prompt, referenceAspectRatio);

    const formatTimestamp = () => {
      try {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (_) {
        const now = Date.now();
        return `${new Date(now).getHours()}:${String(new Date(now).getMinutes()).padStart(2, '0')}`;
      }
    };

    const userMsg: ChatMessage = {
      id: createMessageId(),
      role: 'user' as const,
      content: prompt,
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      images: [],
    };

    const imageId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const assistantMsg: ChatMessage = {
      id: createMessageId(),
      role: 'assistant',
      content: '',
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      images: [
        {
          id: imageId,
          url: '',
          prompt: imageRequest.prompt,
          aspectRatio: imageRequest.aspectRatio,
          referenceImageUrl,
          status: shouldEnhancePrompt ? 'enhancing' : 'generating',
        },
      ],
    };

    const newMessages = [...messages, userMsg, assistantMsg];
    pendingQuestionScrollRef.current = userMsg.id;
    setMessages(newMessages);
    setInputValue('');
    setIsStreaming(true);
    setHeavyLoading({
      active: true,
      type: 'image',
      states: [
        ...(shouldEnhancePrompt ? ['Enhancing your prompt'] : []),
        'Crafting composition',
        'Rendering image',
        'Applying finishing touches',
      ],
    });

    // Persist the user prompt to transcript (images themselves are stripped).
    if (!isGuest) {
      saveChatSession({
        id: sessionIdRef.current,
        title: prompt.length > 60 ? prompt.slice(0, 57) + '…' : prompt,
        subject: selectedContext.subject,
        unit: selectedContext.unit,
        mode,
        timestamp: Date.now(),
      });
      saveChatTranscript(sessionIdRef.current, newMessages);
    }

    // Get user's personal OpenRouter key if available (server falls back to Flux generator)
    const userApiKey =
      typeof window !== 'undefined'
        ? localStorage.getItem('user_openrouter_key') ||
          (document.cookie
            .split('; ')
            .find((row) => row.startsWith('user_openrouter_key='))
            ?.split('=')[1] ??
            '')
        : '';

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userApiKey) headers['Authorization'] = `Bearer ${userApiKey}`;
      let generationPrompt = imageRequest.prompt;
      let generationStyle: string | undefined;
      let generationResolution = imageRequest.resolution;
      let promptWasEnhanced = false;
      const noteEnhancementFallback = () => {
        setMessages((prev) =>
          prev.map((message) => {
            if (message.id !== assistantMsg.id || !message.images?.length) return message;
            return {
              ...message,
              images: [
                {
                  ...message.images[0],
                  enhancementWarning:
                    'Prompt enhancement is unavailable. Using your original prompt.',
                },
              ],
            };
          })
        );
      };
      if (shouldEnhancePrompt) {
        try {
          const enhanceResponse = await fetch('/api/enhance-prompt', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              prompt: imageRequest.prompt,
              style: referenceStyle,
              aspectRatio: imageRequest.aspectRatio,
              resolution: imageRequest.resolution,
              referencePrompt,
              isEdit: Boolean(referenceImageUrl),
            }),
          });
          if (enhanceResponse.ok) {
            const enhancement = (await enhanceResponse.json()) as {
              enhancedPrompt?: string;
              style?: string;
              enhanced?: boolean;
              resolution?: string;
            };
            if (
              typeof enhancement.enhancedPrompt === 'string' &&
              enhancement.enhancedPrompt.trim()
            ) {
              generationPrompt = enhancement.enhancedPrompt.trim();
              generationStyle = enhancement.style;
              generationResolution = enhancement.resolution || generationResolution;
              promptWasEnhanced = true;
              setMessages((prev) =>
                prev.map((message) => {
                  if (message.id !== assistantMsg.id || !message.images?.length) return message;
                  return {
                    ...message,
                    images: [
                      {
                        ...message.images[0],
                        enhancedPrompt: enhancement.enhanced ? generationPrompt : undefined,
                        style: generationStyle,
                        status: 'generating',
                      },
                    ],
                  };
                })
              );
            }
          } else {
            noteEnhancementFallback();
            console.warn(
              '[Image Generation] Prompt enhancement unavailable; using the original prompt.'
            );
          }
        } catch {
          noteEnhancementFallback();
          console.warn('[Image Generation] Prompt enhancement failed; using the original prompt.');
        }
      }
      setMessages((prev) =>
        prev.map((message) => {
          if (message.id !== assistantMsg.id || !message.images?.length) return message;
          return { ...message, images: [{ ...message.images[0], status: 'generating' }] };
        })
      );

      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...imageRequest,
          prompt: generationPrompt,
          originalPrompt: imageRequest.prompt,
          promptIsEnhanced: promptWasEnhanced,
          promptIsFinal: true,
          style: generationStyle,
          resolution: generationResolution,
          referenceImageUrl,
          referencePrompt,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if ((res.status === 401 || res.status === 403) && userApiKey) {
          toast.error('Your connected API key was rejected. Please check your key settings.');
          handleConnectOpenRouter();
        }
        throw new Error(data.error || `Image generation failed (${res.status})`);
      }

      const imageResult = (await res.json()) as {
        imageUrl: string;
        model?: string;
        revisedPrompt?: string;
        style?: string;
      };
      if (typeof imageResult?.imageUrl !== 'string' || !imageResult.imageUrl) {
        throw new Error('The image model returned an empty result. Please try again.');
      }
      const { imageUrl } = imageResult;

      addGeneratedAsset({
        title: prompt.length > 42 ? `${prompt.slice(0, 42)}…` : prompt,
        type: 'image',
        description: 'Generated by e-Mate',
        url: imageUrl,
      });

      // Patch the assistant message's image to done state.
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantMsg.id || !m.images?.length) return m;
          return {
            ...m,
            images: [
              {
                ...m.images[0],
                url: imageUrl,
                model: imageResult.model,
                revisedPrompt: imageResult.revisedPrompt,
                style: imageResult.style || generationStyle,
                status: 'done',
              },
            ],
          };
        })
      );
    } catch (err) {
      const msg = err?.message || 'Image generation failed. Try again.';
      toast.error(msg);
      // Patch the image to error state so the user can retry.
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantMsg.id || !m.images?.length) return m;
          return {
            ...m,
            images: [{ ...m.images[0], status: 'error', errorMessage: msg }],
            content: msg,
          };
        })
      );
    } finally {
      setIsStreaming(false);
      setHeavyLoading({ active: false, type: null, states: [] });
    }
  };

  /** Re-run image generation for an existing assistant message's image. */
  const handleRegenerateImage = async (
    messageId: string,
    imageId: string,
    prompt: string,
    promptIsEnhanced = false
  ) => {
    if (isStreaming) return;

    const referenceImageUrl = messages
      .find((message) => message.id === messageId)
      ?.images?.find((image) => image.id === imageId)?.referenceImageUrl;

    // Set the image back to generating state.
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.images) return m;
        return {
          ...m,
          images: m.images.map((img) =>
            img.id === imageId ? { ...img, url: '', status: 'generating' as const } : img
          ),
        };
      })
    );
    setIsStreaming(true);
    const previousImage = messages
      .find((message) => message.id === messageId)
      ?.images?.find((image) => image.id === imageId);
    const imageRequest = getImageRequestOptions(prompt, previousImage?.aspectRatio);

    const userApiKey =
      typeof window !== 'undefined'
        ? localStorage.getItem('user_openrouter_key') ||
          (document.cookie
            .split('; ')
            .find((row) => row.startsWith('user_openrouter_key='))
            ?.split('=')[1] ??
            '')
        : '';

    try {
      const regenHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userApiKey) regenHeaders['Authorization'] = `Bearer ${userApiKey}`;
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: regenHeaders,
        body: JSON.stringify({
          ...imageRequest,
          referenceImageUrl,
          referencePrompt: previousImage?.prompt,
          originalPrompt: previousImage?.prompt,
          promptIsEnhanced,
          promptIsFinal: true,
          style: previousImage?.style,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if ((res.status === 401 || res.status === 403) && userApiKey) {
          toast.error('Your connected API key was rejected. Please check your key settings.');
          handleConnectOpenRouter();
        }
        throw new Error(data.error || `Image generation failed (${res.status})`);
      }

      const imageResult = (await res.json()) as {
        imageUrl: string;
        model?: string;
        revisedPrompt?: string;
        style?: string;
      };
      if (typeof imageResult?.imageUrl !== 'string' || !imageResult.imageUrl) {
        throw new Error('The image model returned an empty result. Please try again.');
      }
      const { imageUrl } = imageResult;

      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId || !m.images) return m;
          return {
            ...m,
            images: m.images.map((img) =>
              img.id === imageId
                ? {
                    ...img,
                    url: imageUrl,
                    aspectRatio: imageRequest.aspectRatio,
                    model: imageResult.model,
                    revisedPrompt: imageResult.revisedPrompt,
                    style: imageResult.style || previousImage?.style,
                    enhancedPrompt: promptIsEnhanced ? imageRequest.prompt : img.enhancedPrompt,
                    status: 'done' as const,
                  }
                : img
            ),
          };
        })
      );
    } catch (err) {
      toast.error(err?.message || 'Regeneration failed. Try again.');
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId || !m.images) return m;
          return {
            ...m,
            images: m.images.map((img) =>
              img.id === imageId
                ? {
                    ...img,
                    status: 'error' as const,
                    errorMessage: err?.message || 'Image generation failed. Try again.',
                  }
                : img
            ),
          };
        })
      );
    } finally {
      setIsStreaming(false);
    }
  };

  return { handleImageSend, handleRegenerateImage };
}
