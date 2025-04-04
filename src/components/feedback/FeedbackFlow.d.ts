declare module './FeedbackFlow' {
  interface FeedbackFlowProps {
    onClose: () => void;
  }
  
  const FeedbackFlow: React.FC<FeedbackFlowProps>;
  export default FeedbackFlow;
} 