import { motion } from 'framer-motion';

export interface ConnectionOverlayProps {
  message?: string;
}

const ConnectionOverlay = ({ message = 'Connecting to WebSocket...' }: ConnectionOverlayProps) => {
  return (
    <div className="fixed inset-0 bg-th-canvas z-50 flex flex-col items-center justify-center">
      <motion.div
        className="w-6 h-6 border-4 border-white/20 border-t-white rounded-full"
        animate={{
          rotate: 360,
        }}
        transition={{
          duration: 1.2,
          ease: 'linear',
          repeat: Infinity,
        }}
      />
      <h3 className="text-white text-lg mt-6 font-medium mb-2">{message}</h3>
      <p className="text-neutral-400 text-sm text-center">
        We&apos;re establishing a secure connection to your server. This should only take a moment.
      </p>
    </div>
  );
};

export default ConnectionOverlay;
