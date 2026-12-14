import { useNavigate } from 'react-router-dom';

const NotFound = () => {
  useNavigate();

  return (
    <div className="bg-th-deep min-h-screen flex items-center justify-center p-4">
      <div className="text-sm text-gray-300 font-medium">
        404 | This page could not be found.
      </div>
    </div>
  );
};

export default NotFound;
