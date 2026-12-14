import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ContactProfileModal from '../components/contacts/ContactProfileModal';

/**
 * Unified Profile Route (/profile/:userId)
 * Uses the exact same ContactProfileModal (with email, location, bio, permissions, calls, messaging)
 * so every profile entry point across Search, Contacts, Groups, and Chats is 100% consistent.
 */
const UserProfilePage = () => {
  const { userId } = useParams();
  const navigate = useNavigate();

  return (
    <div className="flex-1 h-full bg-white dark:bg-black">
      <ContactProfileModal
        isOpen={Boolean(userId)}
        userId={userId}
        onClose={() => navigate(-1)}
      />
    </div>
  );
};

export default UserProfilePage;
