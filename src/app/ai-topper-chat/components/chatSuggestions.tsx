'use client';

import React from 'react';
import {
  Zap,
  BookOpen,
  Brain,
  FileText,
  Lightbulb,
  Compass,
  Code2,
  PenLine,
  GraduationCap,
  Hourglass,
  Layers,
  ListChecks,
  Target,
  HelpCircle,
  CheckCircle2,
} from 'lucide-react';
import type { ChatMessage } from './AITopperChatScreen';

export interface SuggestionItem {
  icon: React.ElementType;
  text: string;
  prompt: string;
}

export interface SuggestionCategory {
  id: string;
  label: string;
  icon: React.ElementType;
  items: SuggestionItem[];
}

export function buildDocumentContext(messages: ChatMessage[]): string {
  return messages
    .slice(-10)
    .map((message) => {
      const attachmentText = message.attachments
        ?.map((attachment) => attachment.text?.trim())
        .filter(Boolean)
        .join('\n');
      const content = [message.content?.trim(), attachmentText].filter(Boolean).join('\n');
      return content ? `${message.role.toUpperCase()}: ${content}` : '';
    })
    .filter(Boolean)
    .join('\n\n')
    .slice(-10000);
}

export const STUDY_CATEGORIES: SuggestionCategory[] = [
  {
    id: 'suggested',
    label: 'Suggested',
    icon: Lightbulb,
    items: [
      {
        icon: Layers,
        text: 'Build a quiz, flashcards and a downloadable study guide',
        prompt:
          '/agent Create 5 flashcards, a 5-question quiz, a 7-day study plan and a PDF about ',
      },
      {
        icon: Hourglass,
        text: 'A 15-minute high-yield study sprint plan for my next exam',
        prompt: 'Create a 15-minute high-yield study sprint plan for my next exam: ',
      },
      {
        icon: Layers,
        text: 'Explain this concept step-by-step with exam-ready clarity',
        prompt: 'Explain this concept step-by-step with exam-ready clarity: ',
      },
      {
        icon: BookOpen,
        text: '5 active recall flashcards with test questions and answers',
        prompt: 'Generate 5 active recall flashcards with test questions and answers on: ',
      },
    ],
  },
  {
    id: 'sprint',
    label: 'Study Sprint',
    icon: Zap,
    items: [
      {
        icon: FileText,
        text: 'Rapid revision cheat-sheet with core formulas and definitions',
        prompt: 'Create a rapid revision one-pager with essential formulas and definitions for: ',
      },
      {
        icon: Target,
        text: 'Identify the top 3 most common exam traps and pitfalls',
        prompt:
          'What are the top 3 most common exam traps, misconceptions, and mistakes students make in: ',
      },
      {
        icon: Hourglass,
        text: 'Break down this chapter into a 3-day spaced repetition cycle',
        prompt:
          'Break down this chapter into an efficient 3-day spaced repetition review schedule: ',
      },
    ],
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    icon: BookOpen,
    items: [
      {
        icon: Layers,
        text: 'Active recall Q&A flashcards with difficulty ratings',
        prompt:
          'Generate 5 high-yield active recall flashcard pairs (Question & Answer) with difficulty levels for: ',
      },
      {
        icon: HelpCircle,
        text: 'Quick self-test quiz on essential terms and concepts',
        prompt: 'Quiz me on the 5 most critical foundational concepts and terms in: ',
      },
      {
        icon: CheckCircle2,
        text: 'Formula flashcards for equations, variables, and units',
        prompt:
          'Create quick-reference formula flashcards explaining each variable, unit, and condition for: ',
      },
    ],
  },
  {
    id: 'examprep',
    label: 'Exam Prep',
    icon: GraduationCap,
    items: [
      {
        icon: ListChecks,
        text: 'Draft 3 multiple-choice practice questions with detailed solutions',
        prompt:
          'Generate 3 exam-style multiple-choice questions (MCQs) with four options and thorough explanations for: ',
      },
      {
        icon: PenLine,
        text: 'Simulate a 5-mark short answer question with marking rubric',
        prompt:
          'Provide a realistic 5-mark university exam question along with a model answer and step-by-step marking scheme for: ',
      },
      {
        icon: Target,
        text: 'Predict high-probability exam questions from this topic',
        prompt:
          'What are the highest probability exam questions and core derivations typically asked from: ',
      },
    ],
  },
  {
    id: 'deepdive',
    label: 'Deep Dive',
    icon: Compass,
    items: [
      {
        icon: Lightbulb,
        text: 'Explain the intuition behind this concept like I am 5',
        prompt:
          'Explain the core intuition and real-world analogy behind this concept as simply as possible: ',
      },
      {
        icon: Code2,
        text: 'Help me write, trace, or optimize algorithm code',
        prompt: 'Help me write, trace, and analyze the time/space complexity for: ',
      },
      {
        icon: Compass,
        text: 'Compare and contrast two competing theories or methods',
        prompt: 'Compare and contrast the key trade-offs, advantages, and limitations between: ',
      },
    ],
  },
];

export const GENERAL_CATEGORIES: SuggestionCategory[] = [
  {
    id: 'suggested',
    label: 'Suggested',
    icon: Lightbulb,
    items: [
      {
        icon: Brain,
        text: 'Brainstorm creative solutions and fresh perspectives for a project',
        prompt: 'Help me brainstorm creative solutions and fresh perspectives for: ',
      },
      {
        icon: Code2,
        text: 'Debug, explain, or optimize a piece of code',
        prompt: 'Help me debug, optimize, and explain this code: ',
      },
      {
        icon: PenLine,
        text: 'Draft or polish an important message, proposal, or document',
        prompt: 'Help me write and refine a clear, compelling draft for: ',
      },
    ],
  },
  {
    id: 'coding',
    label: 'Code & Dev',
    icon: Code2,
    items: [
      {
        icon: Code2,
        text: 'Write a clean, production-ready function with error handling',
        prompt: 'Write a clean, well-tested, production-ready function for: ',
      },
      {
        icon: Layers,
        text: 'Analyze time & space complexity with step-by-step optimization',
        prompt: 'Analyze the algorithmic time and space complexity of this approach: ',
      },
      {
        icon: CheckCircle2,
        text: 'Review logic for potential edge cases and security issues',
        prompt:
          'Perform a thorough code review looking for edge cases, performance bottlenecks, and bugs: ',
      },
    ],
  },
  {
    id: 'writing',
    label: 'Writing',
    icon: PenLine,
    items: [
      {
        icon: FileText,
        text: 'Polish draft to be more engaging, crisp, and professional',
        prompt: 'Rewrite and polish this text to sound more engaging, crisp, and professional: ',
      },
      {
        icon: ListChecks,
        text: 'Summarize long content into 3 actionable key takeaways',
        prompt: 'Summarize the following text into 3 high-impact, actionable takeaways: ',
      },
      {
        icon: Lightbulb,
        text: 'Reframe complex ideas into clear analogies and bullet points',
        prompt: 'Explain and reframe this complex idea using clear real-world analogies: ',
      },
    ],
  },
  {
    id: 'brainstorm',
    label: 'Brainstorm',
    icon: Brain,
    items: [
      {
        icon: Target,
        text: 'Generate 5 innovative angles or strategic ideas',
        prompt: 'Generate 5 innovative, out-of-the-box ideas for: ',
      },
      {
        icon: Hourglass,
        text: 'Create a structured step-by-step roadmap to achieve a goal',
        prompt: 'Create a realistic, milestone-based step-by-step roadmap for: ',
      },
      {
        icon: Compass,
        text: 'Weigh the trade-offs, pros, and cons of different options',
        prompt: 'Give me a structured comparative trade-off analysis of: ',
      },
    ],
  },
];

export const GENERAL_QUESTIONS = [
  "what's on your mind today?",
  'what would you like to explore today?',
  'how can I help you right now?',
  'what are we working on today?',
  'what idea is on your mind?',
];

export const STUDY_QUESTIONS = [
  'what are you studying today?',
  'what topic are we tackling today?',
  'ready to master a new concept?',
  'what would you like to revise today?',
  'what subject are we conquering today?',
];
