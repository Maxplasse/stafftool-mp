export type Database = {
  public: {
    Tables: {
      expertises: {
        Row: {
          id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
      };
      // ... other existing tables
    };
  };
}; 