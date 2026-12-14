import { useState, useEffect, useRef } from 'react';
import { StreamVideoClient } from '@stream-io/video-react-sdk';
import { GETSTREAM_API_KEY, fetchStreamToken } from '../lib/getStream';

/**
 * Ilova darajasida (App.jsx) BIR MARTA ishlatiladi — tizimga kirilgan
 * zahoti GetStream'ga ulanadi va shu ulanish orqali BUTUN ilova bo'ylab
 * kiruvchi qo'ng'iroqlar (useCalls()) kuzatib turiladi.
 *
 * @param {Object|null} currentUser - Tizimga kirgan foydalanuvchi obyekti
 * @returns {{ client: StreamVideoClient|null, isConnecting: boolean, error: Error|null }}
 */
export function useStreamVideoClient(currentUser) {
  const [client, setClient] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  const clientRef = useRef(null);
  const activeUserIdRef = useRef(null);

  useEffect(() => {
    let isCancelled = false;

    // Tizimga kirilmagan bo'lsa yoki API Key bo'lmasa, ulanishni tozalaymiz
    if (!currentUser?.id || !GETSTREAM_API_KEY) {
      if (clientRef.current) {
        clientRef.current.disconnectUser().catch(() => {});
        clientRef.current = null;
        activeUserIdRef.current = null;
      }
      setClient(null);
      setIsConnecting(false);
      return undefined;
    }

    // Foydalanuvchi almashmagan bo'lsa, qayta ulanish shart emas
    if (clientRef.current && activeUserIdRef.current === String(currentUser.id)) {
      return undefined;
    }

    async function initClient() {
      setIsConnecting(true);
      setError(null);

      try {
        // Avvalgi ulanish mavjud bo'lsa tozalaymiz
        if (clientRef.current) {
          await clientRef.current.disconnectUser().catch(() => {});
          clientRef.current = null;
          activeUserIdRef.current = null;
        }

        // Ism va familiyani toza shakllantirish
        const fullName = [currentUser.first_name, currentUser.last_name]
          .filter(Boolean)
          .join(' ')
          .trim();

        const user = {
          id: String(currentUser.id), // GetStream string id talab qiladi
          name: fullName || currentUser.username || 'Foydalanuvchi',
          image: currentUser.avatar_url || currentUser.avatar || undefined,
        };

        // React Strict Mode'da ikki marta instansiya yaratilmasligi uchun getOrCreateInstance ishlatamiz
        const streamClient = StreamVideoClient.getOrCreateInstance({
          apiKey: GETSTREAM_API_KEY,
          user,
          tokenProvider: async () => {
            const data = await fetchStreamToken();
            return data.token;
          },
        });

        if (isCancelled) {
          await streamClient.disconnectUser().catch(() => {});
          return;
        }

        clientRef.current = streamClient;
        activeUserIdRef.current = String(currentUser.id);

        setClient(streamClient);
      } catch (err) {
        console.error("GetStream'ga ulanishda xatolik:", err);
        if (!isCancelled) {
          setError(err);
          setClient(null);
        }
      } finally {
        if (!isCancelled) {
          setIsConnecting(false);
        }
      }
    }

    initClient();

    return () => {
      isCancelled = true;
    };
  }, [currentUser?.id]);

  // Component unmount bo'lganda (ilova yopilganda) resurslarni tozalash
  useEffect(() => {
    return () => {
      if (clientRef.current) {
        clientRef.current.disconnectUser().catch(() => {});
        clientRef.current = null;
        activeUserIdRef.current = null;
      }
    };
  }, []);

  return { client, isConnecting, error };
}

export default useStreamVideoClient;
