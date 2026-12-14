import { Outlet, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import MasterDetailShell from './MasterDetailShell';
import NoChatSelected from './NoChatSelected';
import Loader from '../ui/Loader';

// Lazy: /chats deyarli har bir sessiyada zudlik bilan kerak bo'lsa-da, uni
// asosiy bundle'dan alohida ushlab turish parse/execute vaqtini kamaytiradi.
const ChatsListPage = lazy(() => import('../../pages/ChatsListPage'));

const ChatsShell = () => {
  const location = useLocation();
  const isDetailRoute = location.pathname.startsWith('/chat/');

  return (
    <MasterDetailShell
      master={
        <Suspense fallback={<Loader />}>
          <ChatsListPage />
        </Suspense>
      }
      detail={<Outlet />}
      hasDetail={isDetailRoute}
      emptyDetail={<NoChatSelected />}
      masterWidth={380}
    />
  );
};

export default ChatsShell;
