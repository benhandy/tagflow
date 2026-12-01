module.exports = {
  style: {
    postcss: {
      plugins: (plugins) => [
        ...plugins,
        require('tailwindcss'),
        require('autoprefixer'),
      ],
    },
  },
};
