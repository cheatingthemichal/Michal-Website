const withFonts = require('next-fonts');
const withImages = require('next-images');
const withTM = require('next-transpile-modules')([
  '@react95/core',
  '@react95/icons',
]);

const nextConfig = {
  images: {
    disableStaticImages: true,
  },
  async rewrites() {
    return [
      {
        source: '/terrain/:z/:x/:y.png',
        destination: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/:z/:x/:y.png',
      },
    ];
  },
};

module.exports = withTM(withFonts(withImages(nextConfig)));
