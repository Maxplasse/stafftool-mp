export const getCategoryColor = (category: string) => {
  switch (category.toLowerCase()) {
    case 'marketing':
      return 'bg-pink-100 border-pink-200 text-pink-700';
    case 'product management':
      return 'bg-purple-100 border-purple-200 text-purple-700';
    case 'product design':
      return 'bg-blue-100 border-blue-200 text-blue-700';
    case 'product build':
      return 'bg-indigo-100 border-indigo-200 text-indigo-700';
    default:
      return 'bg-gray-100 border-gray-200 text-gray-700';
  }
}; 