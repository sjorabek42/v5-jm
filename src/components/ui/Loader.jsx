import React from 'react';

const loaderStyles = `
  @keyframes iosSpin {
    0% { opacity: 1; }
    100% { opacity: 0.15; }
  }

  .ios-spinner {
    position: relative;
    width: 36px;
    height: 36px;
    display: inline-block;
  }

  .ios-spinner-blade {
    position: absolute;
    left: 46%;
    top: 37%;
    width: 3px;
    height: 9px;
    border-radius: 1.5px;
    animation: iosSpin 1s linear infinite;
  }

  /* iOS spinner barlarining joylashuvi va kechikish vaqtlari (12 ta chiziq) */
  .ios-spinner-blade:nth-child(1)  { transform: rotate(0deg) translate(0, -10px); animation-delay: -0.9167s; }
  .ios-spinner-blade:nth-child(2)  { transform: rotate(30deg) translate(0, -10px); animation-delay: -0.8333s; }
  .ios-spinner-blade:nth-child(3)  { transform: rotate(60deg) translate(0, -10px); animation-delay: -0.75s; }
  .ios-spinner-blade:nth-child(4)  { transform: rotate(90deg) translate(0, -10px); animation-delay: -0.6667s; }
  .ios-spinner-blade:nth-child(5)  { transform: rotate(120deg) translate(0, -10px); animation-delay: -0.5833s; }
  .ios-spinner-blade:nth-child(6)  { transform: rotate(150deg) translate(0, -10px); animation-delay: -0.5s; }
  .ios-spinner-blade:nth-child(7)  { transform: rotate(180deg) translate(0, -10px); animation-delay: -0.4167s; }
  .ios-spinner-blade:nth-child(8)  { transform: rotate(210deg) translate(0, -10px); animation-delay: -0.3333s; }
  .ios-spinner-blade:nth-child(9)  { transform: rotate(240deg) translate(0, -10px); animation-delay: -0.25s; }
  .ios-spinner-blade:nth-child(10) { transform: rotate(270deg) translate(0, -10px); animation-delay: -0.1667s; }
  .ios-spinner-blade:nth-child(11) { transform: rotate(300deg) translate(0, -10px); animation-delay: -0.0833s; }
  .ios-spinner-blade:nth-child(12) { transform: rotate(330deg) translate(0, -10px); animation-delay: 0s; }

  /* Ranglar: Light va Dark rejimlar uchun */
  @media (prefers-color-scheme: light) {
    .ios-spinner-blade { background-color: #3c3c43; }
  }
  @media (prefers-color-scheme: dark) {
    .ios-spinner-blade { background-color: #ebebf5; }
  }

  /* Agar ilova ichida dark/light klasslari ishlatilsa */
  :global(.dark) .ios-spinner-blade { background-color: #ebebf5 !important; }
  :global(:not(.dark)) .ios-spinner-blade { background-color: #3c3c43 !important; }
`;

const Loader = ({ fullScreen = false }) => {
  const loaderEl = (
    <>
      <style>{loaderStyles}</style>
      <div className="ios-spinner" role="status" aria-label="Yuklanmoqda">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="ios-spinner-blade" />
        ))}
      </div>
    </>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-[999999] bg-white dark:bg-black flex items-center justify-center w-full h-[100dvh] transition-colors duration-300">
        {loaderEl}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center w-full h-full py-4">
      {loaderEl}
    </div>
  );
};

export default Loader;
