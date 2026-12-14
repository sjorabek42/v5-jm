import React from 'react';
import { useIsDesktop } from '../../hooks/useIsDesktop';

const MasterDetailShell = ({
  master,
  detail,
  hasDetail = false,
  emptyDetail = null,
}) => {
  const isDesktop = useIsDesktop();

  if (!isDesktop) {
    return hasDetail ? detail : master;
  }

  return (
    <div className="flex h-full w-full min-h-0 overflow-hidden">
      <div
        style={{ width: 'clamp(310px, 32vw, 410px)' }}
        className="shrink-0 h-full min-h-0 border-r border-black/[0.06] dark:border-white/[0.08] flex flex-col overflow-hidden"
      >
        {master}
      </div>
      <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col overflow-hidden relative">
        {hasDetail ? detail : emptyDetail}
      </div>
    </div>
  );
};

export default MasterDetailShell;
