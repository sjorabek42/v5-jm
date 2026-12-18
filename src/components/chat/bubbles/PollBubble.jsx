import { useEffect, useState, useCallback, useMemo, memo } from 'react';
import { useSelector } from 'react-redux';
import { m } from 'framer-motion';
import { BarChart3, Check, Users, Lock } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { FormattedRichText } from './TextBubble';
import { supabase } from '../../../config/supabaseClient';
import { selectUser } from '../../../redux/authSlice';
import { triggerHaptic } from '../../../utils/notificationManager';

const POLL_WIDTH_CLASS =
  'w-[min(80vw,360px)] sm:w-[360px] lg:w-[400px] max-w-full min-w-0';

const PollBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector(selectUser);
  const isMe = message?.user_id === currentUser?.id;

  const [poll, setPoll] = useState(null);
  const [options, setOptions] = useState([]);
  const [votes, setVotes] = useState([]);
  const [isVoting, setIsVoting] = useState(false);

  const loadPoll = useCallback(async () => {
    if (!message?.id) return;
    const targetMsgId = message?.forwarded_message_id || message.id;

    let { data: pollData } = await supabase
      .from('polls')
      .select('*')
      .eq('message_id', targetMsgId)
      .maybeSingle();

    if (!pollData && targetMsgId !== message.id) {
      const fallbackRes = await supabase
        .from('polls')
        .select('*')
        .eq('message_id', message.id)
        .maybeSingle();
      pollData = fallbackRes.data;
    }

    if (!pollData) return;
    setPoll(pollData);

    const [{ data: optData }, { data: voteData }] = await Promise.all([
      supabase
        .from('poll_options')
        .select('*')
        .eq('poll_id', pollData.id)
        .order('position'),
      supabase.from('poll_votes').select('*').eq('poll_id', pollData.id),
    ]);
    setOptions(optData || []);
    setVotes(voteData || []);
  }, [message?.id, message?.forwarded_message_id]);

  useEffect(() => {
    loadPoll();
  }, [loadPoll]);

  useEffect(() => {
    if (!poll?.id) return undefined;
    const channel = supabase
      .channel(`poll-votes-${poll.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'poll_votes',
          filter: `poll_id=eq.${poll.id}`,
        },
        () => loadPoll()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [poll?.id, loadPoll]);

  const { totalVotes, countsByOption, myVoteSet } = useMemo(() => {
    const map = new Map();
    const mine = new Set();
    for (const v of votes) {
      map.set(v.option_id, (map.get(v.option_id) || 0) + 1);
      if (currentUser?.id && v.user_id === currentUser.id) {
        mine.add(v.option_id);
      }
    }
    return {
      totalVotes: votes.length,
      countsByOption: map,
      myVoteSet: mine,
    };
  }, [votes, currentUser?.id]);

  const handleVote = useCallback(
    async (e, optionId) => {
      e.stopPropagation();
      if (!poll || !currentUser?.id || isVoting || poll.closed_at) return;

      setIsVoting(true);
      triggerHaptic('light');
      try {
        const alreadyVoted = myVoteSet.has(optionId);
        if (alreadyVoted) {
          await supabase
            .from('poll_votes')
            .delete()
            .eq('poll_id', poll.id)
            .eq('option_id', optionId)
            .eq('user_id', currentUser.id);
        } else {
          if (!poll.allows_multiple && myVoteSet.size > 0) {
            await supabase
              .from('poll_votes')
              .delete()
              .eq('poll_id', poll.id)
              .eq('user_id', currentUser.id);
          }
          await supabase.from('poll_votes').insert({
            poll_id: poll.id,
            option_id: optionId,
            user_id: currentUser.id,
          });
        }
        await loadPoll();
      } finally {
        setIsVoting(false);
      }
    },
    [poll, currentUser?.id, isVoting, myVoteSet, loadPoll]
  );

  if (!poll) {
    return (
      <BaseBubble {...props} isMe={isMe}>
        <div className={`${POLL_WIDTH_CLASS} py-2.5 flex items-center gap-2 text-[length:var(--msg-font-size)] font-medium opacity-75`}>
          <BarChart3 size={17} className="shrink-0" />
          <span>So'rovnoma yuklanmoqda...</span>
        </div>
      </BaseBubble>
    );
  }

  return (
    <BaseBubble {...props} isMe={isMe}>
      <div className={`${POLL_WIDTH_CLASS} flex flex-col gap-2.5 py-0.5 select-none`}>
        {/* Sarlavha */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider truncate ${
              isMe ? 'text-white/85' : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
            }`}
          >
            <BarChart3 size={13} className="shrink-0" />
            <span className="truncate">
              {poll.allows_multiple ? "Ko'p tanlovli so'rovnoma" : "So'rovnoma"}
            </span>
          </span>
          {poll.closed_at && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                isMe
                  ? 'bg-white/22 text-white'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              <Lock size={10} /> Yopilgan
            </span>
          )}
        </div>

        {/* Savol matni */}
        <div
          className={`lg-msg-text text-[length:calc(var(--msg-font-size)+0.5px)] leading-[var(--msg-line-height)] font-semibold ${
            isMe ? 'text-white' : 'text-neutral-900 dark:text-white'
          }`}
        >
          <FormattedRichText
            text={poll.question}
            onMentionClick={props.onMentionClick}
            isOwn={isMe}
          />
        </div>

        {/* Responsive Liquid Glass variant tugmalari */}
        <div className="flex flex-col gap-2 min-w-0">
          {options.map((opt) => {
            const optVotes = countsByOption.get(opt.id) || 0;
            const percent = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
            const isMine = myVoteSet.has(opt.id);

            const btnSurface = isMe
              ? isMine
                ? 'bg-white/26 border-white/60 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_6px_16px_-8px_rgba(0,0,0,0.32)]'
                : 'bg-white/14 hover:bg-white/22 border-white/28 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.32)]'
              : isMine
                ? 'bg-[var(--accent)]/16 dark:bg-[var(--accent)]/26 border-[var(--accent)]/60 dark:border-[var(--accent-light)]/65 text-neutral-900 dark:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_16px_-8px_rgba(15,23,42,0.18)]'
                : 'bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border-black/12 dark:border-white/16 text-neutral-900 dark:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]';

            const fillSurface = isMe
              ? isMine
                ? 'bg-white/32'
                : 'bg-white/16'
              : isMine
                ? 'bg-[var(--accent)]/24 dark:bg-[var(--accent-light)]/26'
                : 'bg-black/[0.08] dark:bg-white/[0.12]';

            const checkSurface = isMe
              ? isMine
                ? 'bg-white text-[var(--accent)] border-white'
                : 'bg-transparent border-white/55'
              : isMine
                ? 'bg-[var(--accent)] dark:bg-[var(--accent-light)] text-white border-transparent'
                : 'bg-transparent border-neutral-400/70 dark:border-white/40';

            return (
              <button
                key={opt.id}
                type="button"
                onClick={(e) => handleVote(e, opt.id)}
                disabled={isVoting || Boolean(poll.closed_at)}
                aria-pressed={isMine}
                className={`relative w-full min-h-[44px] text-left rounded-[15px] overflow-hidden border backdrop-blur-md transition-all duration-150 active:scale-[0.985] cursor-pointer disabled:cursor-default disabled:opacity-75 ${btnSurface}`}
              >
                <m.div
                  initial={false}
                  animate={{ width: `${percent}%` }}
                  transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                  className={`pointer-events-none absolute inset-y-0 left-0 ${fillSurface}`}
                />

                <div className="relative z-10 flex items-center justify-between gap-2.5 px-3 py-2.5 min-w-0">
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <span
                      className={`w-[18px] h-[18px] rounded-full shrink-0 border flex items-center justify-center transition-colors ${checkSurface}`}
                    >
                      {isMine && <Check size={11} strokeWidth={3.2} />}
                    </span>
                    <span className="lg-msg-text flex-1 min-w-0 text-[length:var(--msg-font-size)] leading-[var(--msg-line-height)] font-medium break-words [overflow-wrap:anywhere]">
                      <FormattedRichText
                        text={opt.option_text}
                        onMentionClick={props.onMentionClick}
                        isOwn={isMe}
                        inline
                      />
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {totalVotes > 0 && (
                      <span
                        className={`text-[11px] font-medium tabular-nums ${
                          isMe ? 'text-white/75' : 'text-neutral-500 dark:text-white/60'
                        }`}
                      >
                        {optVotes}
                      </span>
                    )}
                    <span
                      className={`text-[12px] font-bold tabular-nums px-2 py-0.5 rounded-full ${
                        isMe
                          ? 'bg-black/18 text-white'
                          : 'bg-white/80 dark:bg-black/35 text-neutral-900 dark:text-white'
                      }`}
                    >
                      {percent}%
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Pastki statistika */}
        <div
          className={`flex items-center gap-1.5 pt-0.5 text-[11.5px] font-medium tabular-nums ${
            isMe ? 'text-white/80' : 'text-neutral-500 dark:text-white/65'
          }`}
        >
          <Users size={13} className="shrink-0" />
          <span>
            {totalVotes} ovoz{poll.is_anonymous ? ' · anonim' : ''}
          </span>
        </div>
      </div>
    </BaseBubble>
  );
};

export default memo(PollBubble);