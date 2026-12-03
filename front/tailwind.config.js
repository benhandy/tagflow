module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          main: '#111111',
          light: '#F5F5F5',
          dark: '#333333',
        },
        link: {
          DEFAULT: '#0066CC',
          hover: '#004C99',
        },
        neutral: {
          background: '#FFFFFF',
          border: '#E5E5E5',
          text: {
            primary: '#111111',
            secondary: '#555555',
          }
        },
        feedback: {
          success: '#10B981',
          error: '#EF4444',
          warning: '#F59E0B',
        }
      }
    }
  }
};
