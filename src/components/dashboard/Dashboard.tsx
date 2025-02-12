import CreateGraph from './CreateGraph';

const Dashboard = () => {
  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <CreateGraph />
      </div>
      {/* Rest of your dashboard content */}
    </div>
  );
};

export default Dashboard;