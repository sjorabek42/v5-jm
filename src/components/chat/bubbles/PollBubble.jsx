import React, { useEffect, useState, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { m } from 'framer-motion';
import { BarChart3, Check, Users } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { supabase } from '../../../config/supabaseClient';
import { selectUser } from '../../../redux/authSlice';
import { triggerHaptic } from '../../../utils/notificationManager';

const PollBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector(selectUser);
  const [poll, setPoll] = useState(null);
  const [options, setOptions] = useState([]);
  const [votes, setVotes] = useState([]);
  const [isVoting, setIsVoting] = useState(false);

  const loadPoll = useCallback(async () => {
    const { data: pollData } = await supabase.from('polls').select('*').eq('message_id', message.id).maybeSingle();
    if (!pollData) return;
    setPoll(pollData);

    const [{ data: optData }, { data: voteData }] = await Promise.all([
      supabase.from('poll_options').select('*').eq('poll_id', pollData.id).order('position'),
      supabase.from('poll_votes').select('*').eq('poll_id', pollData.id),
    ]);
    setOptions(optData || []);
    setVotes(voteData || []);
  }, [message.id]);

  useEffect(() => {
    loadPoll();
    const channel = supabase
      .channel(`poll-votes-${message.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_votes' }, () => loadPoll())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [loadPoll, message.id]);

  if (!poll) {
    return (
      <BaseBubble {...props}>
        <div className="px-4 py-3 flex items-center gap-2 text-sm opacity-70">
          <BarChart3 size={16} /> So'rovnoma yuklanmoqda...
        </div>
      </BaseBubble>
    );
  }

  const totalVotes = votes.length;
  const myVoteOptionIds = votes.filter((v) => v.user_id === currentUser?.id).map((v) => v.option_id);

  const handleVote = async (optionId) => {
    if (isVoting || poll.closed_at) return;
    setIsVoting(true);
    triggerHaptic('light');
    try {
      const alreadyVoted = myVoteOptionIds.includes(optionId);
      if (alreadyVoted) {
        await supabase.from('poll_votes').delete().eq('poll_id', poll.id).eq('option_id', optionId).eq('user_id', currentUser.id);
      } else {
        if (!poll.allows_multiple && myVoteOptionIds.length > 0) {
          await supabase.from('poll_votes').delete().eq('poll_id', poll.id).eq('user_id', currentUser.id);
        }
        await supabase.from('poll_votes').insert({ poll_id: poll.id, option_id: optionId, user_id: currentUser.id });
      }
      await loadPoll();
    } finally {
      setIsVoting(false);
    }
  };

  return (
    <BaseBubble {...props}>
      <div className="px-3.5 py-3 w-[260px]">
        <div className="flex items-center gap-1.5 mb-1 opacity-70 text-[11px] font-bold uppercase tracking-wide">
          <BarChart3 size={12} /> {poll.allows_multiple ? "Ko'p tanlovli so'rovnoma" : "So'rovnoma"}
        </div>
        <p className="text-[15px] font-semibold mb-2.5 leading-snug">{poll.question}</p>

        <div className="space-y-1.5">
          {options.map((opt) => {
            const optVotes = votes.filter((v) => v.option_id === opt.id).length;
            const percent = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
            const isMine = myVoteOptionIds.includes(opt.id);

            return (
              <button
                key={opt.id}
                type="button"
                onClick={(e) => { e.stopPropagation(); handleVote(opt.id); }}
                disabled={isVoting}
                className="relative w-full text-left rounded-xl overflow-hidden border border-current/10 disabled:opacity-70"
              >
                <m.div
                  initial={{ width: 0 }}
                  animate={{ width: `${percent}%` }}
                  className="absolute inset-y-0 left-0 bg-current/10"
                />
                <div className="relative flex items-center justify-between px-3 py-2 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isMine && <Check size={14} className="shrink-0 text-current" />}
                    <span className="text-[13.5px] truncate">{opt.option_text}</span>
                  </div>
                  <span className="text-[12px] font-bold tabular-nums shrink-0">{percent}%</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 mt-2.5 text-[11px] opacity-60">
          <Users size={11} /> {totalVotes} ovoz {poll.is_anonymous ? '· anonim' : ''}
        </div>
      </div>
    </BaseBubble>
  );
};

export default PollBubble;
