import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, BookOpen, CheckCircle2, Play, RotateCcw } from 'lucide-react';
import { useRedisStream } from '../hooks/useRedisStream';
import type { CommandExecutionDto } from '../types/redis';

export function CurriculumPage() {
  const { snapshot, executeCommand, resetLessons } = useRedisStream();
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [runningCmd, setRunningCmd] = useState<string | null>(null);
  const [inlineOutputs, setInlineOutputs] = useState<Record<string, CommandExecutionDto>>({});

  const lessons = snapshot?.lessons ?? [];
  const categories = ['ALL', ...Array.from(new Set(lessons.map((l) => l.category)))];
  const filtered = categoryFilter === 'ALL' ? lessons : lessons.filter((l) => l.category === categoryFilter);
  const completedCount = lessons.filter((l) => l.completed).length;

  const handleRunSample = async (lessonId: string, cmd: string, mode: 'CLUSTER' | 'SENTINEL' | 'REPLICA') => {
    setRunningCmd(`${lessonId}:${cmd}`);
    try {
      const res = await executeCommand(cmd, mode);
      setInlineOutputs((prev) => ({ ...prev, [lessonId]: res.execution }));
    } finally {
      setRunningCmd(null);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header + Progress Summary */}
      <div className="bg-white rounded-2xl border border-[#E3E6F0] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#DC382C]">
            <BookOpen className="w-4 h-4" />
            <span>Interactive Curriculum · {completedCount} of {lessons.length} completed</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-[#0E1122]">
            Redis Data Structures &amp; Distributed Internals
          </h1>
          <p className="text-sm text-[#525870] max-w-2xl">
            Run any sample command directly against the live database below to mark each track completed, or launch it in the full topology console.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0">
          <div className="w-44 space-y-1">
            <div className="flex justify-between text-xs font-mono text-[#525870] tabular-nums">
              <span>Progress</span>
              <span>{lessons.length ? Math.round((completedCount / lessons.length) * 100) : 0}%</span>
            </div>
            <div className="h-2 bg-[#ECEEF6] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#DC382C] rounded-full transition-all duration-300"
                style={{ width: `${lessons.length ? (completedCount / lessons.length) * 100 : 0}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => resetLessons()}
            className="px-3.5 py-2 rounded-xl border border-[#D4D9E8] hover:bg-[#F6F7FB] text-xs font-semibold text-[#0E1122] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-[#E3E6F0] w-fit">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              categoryFilter === cat
                ? 'bg-[#0E1122] text-white'
                : 'text-[#525870] hover:text-[#0E1122]'
            }`}
          >
            {cat === 'ALL' ? 'All Tracks' : cat}
          </button>
        ))}
      </div>

      {/* Lessons List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filtered.map((lesson) => {
          const output = inlineOutputs[lesson.id];
          return (
            <motion.article
              key={lesson.id}
              layout
              className={`bg-white rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-colors ${
                lesson.completed ? 'border-[#10B981]/60' : 'border-[#E3E6F0]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-[#5B627A]">
                    <span className="font-mono font-semibold text-[#0E1122]">
                      0{lesson.stepOrder}.
                    </span>
                    <span>{lesson.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{lesson.complexity}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lesson.mode}</span>
                  </div>

                  {lesson.completed && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Completed</span>
                    </span>
                  )}
                </div>

                <h2 className="text-lg font-bold font-display text-[#0E1122]">{lesson.title}</h2>
                <p className="text-sm text-[#525870] leading-relaxed">{lesson.summary}</p>
                <p className="text-xs text-[#4A5068] bg-[#F6F7FB] rounded-xl p-3.5 leading-relaxed">
                  {lesson.conceptNotes}
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-2">
                  {lesson.sampleCommands.map((cmd) => {
                    const busy = runningCmd === `${lesson.id}:${cmd}`;
                    return (
                      <div
                        key={cmd}
                        className="rounded-xl bg-[#0B0F1A] border border-[#1E263D] px-3.5 py-2 flex items-center justify-between gap-3"
                      >
                        <code className="text-xs font-mono text-[#E2E8F0] truncate">{cmd}</code>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRunSample(lesson.id, cmd, lesson.mode)}
                          className="px-3 py-1 rounded-lg bg-[#DC382C] hover:bg-[#B9281D] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>{busy ? 'Running' : 'Execute'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {output && (
                  <div className="rounded-xl bg-[#060911] border border-[#1E263D] p-3 font-mono text-xs space-y-1">
                    <div className="flex justify-between text-[11px] text-[#7F8AA8]">
                      <span>Node: {output.targetNodeId}</span>
                      <span>{output.latencyUs}μs</span>
                    </div>
                    <div className={output.status === 'ERR' ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'}>
                      {output.replyLines.join(' | ')}
                    </div>
                  </div>
                )}

                <div className="pt-1 flex justify-end">
                  <Link
                    to={`/console?mode=${lesson.mode}&cmd=${encodeURIComponent(lesson.sampleCommands[0] || '')}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC382C] hover:underline"
                  >
                    <span>Inspect in Topology Console</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
}
