export const getTeamColor = (team?: string) => {
  switch (team?.toLowerCase()) {
    case 'af':
      return 'hover:bg-blue-100/50';
    case 'marketing':
      return 'hover:bg-pink-100/50';
    case 'product':
      return 'hover:bg-purple-100/50';
    case 'transverse':
      return 'hover:bg-green-100/50';
    case 'ux':
      return 'hover:bg-orange-100/50';
    default:
      return 'hover:bg-gray-100/50';
  }
}; 