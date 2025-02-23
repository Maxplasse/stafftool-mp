const TableSkeleton = () => {
  const months = Array(12).fill(0);

  return (
    <div className="animate-pulse">
      <table className="w-full">
        <thead>
          <tr className="border-b">
            <th className="text-left p-4">
              <div className="h-4 w-24 bg-gray-200 rounded" />
            </th>
            <th className="text-right p-4">
              <div className="h-4 w-16 bg-gray-200 rounded ml-auto" />
            </th>
            {months.map((_, i) => (
              <th key={i} className="text-right p-4">
                <div className="h-4 w-12 bg-gray-200 rounded ml-auto" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array(3).fill(0).map((_, i) => (
            <tr key={i} className="border-b">
              <td className="p-4">
                <div className="h-4 w-48 bg-gray-200 rounded" />
              </td>
              <td className="text-right p-4">
                <div className="h-4 w-16 bg-gray-200 rounded ml-auto" />
              </td>
              {months.map((_, j) => (
                <td key={j} className="text-right p-4">
                  <div className="h-4 w-8 bg-gray-200 rounded ml-auto" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default TableSkeleton; 