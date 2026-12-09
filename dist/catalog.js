const ccBy = version => ({
  label: `CC BY ${version}`,
  url: `https://creativecommons.org/licenses/by/${version}/`
});

const entries = [
  {
    id: "spring", title: "Spring", genre: "Phiêu lưu", year: 2019, duration: 464,
    description: "Một cô bé chăn cừu và chú chó nhỏ lên đường đánh thức mùa xuân giữa những ngọn núi phủ sương.",
    uuid: "3d95fb3d-c866-42c8-9db1-fe82f48ccb95", license: ccBy("4.0")
  },
  {
    id: "coffee-run", title: "Coffee Run", genre: "Hài", year: 2020, duration: 184,
    description: "Một tách cà phê đưa cô gái đi qua những khoảnh khắc đã qua trong đời.",
    uuid: "ff8fe61b-026f-4f07-b66b-2a790d6f6ab1", license: ccBy("4.0")
  },
  {
    id: "charge", title: "Charge · Trailer", genre: "Viễn tưởng", year: 2022, duration: 17,
    description: "Đoạn giới thiệu phim khoa học viễn tưởng Charge của Blender Studio.",
    uuid: "3843020c-3c19-4e66-9450-1d46cd578a00",
    file: "f5d4d278-0b27-47b2-8fe4-612d57996ed1", license: ccBy("4.0")
  },
  {
    id: "sintel", title: "Sintel", genre: "Phiêu lưu", year: 2010, duration: 888,
    description: "Một lữ khách mạo hiểm vượt qua miền núi tuyết để tìm lại người bạn rồng đã mất.",
    uuid: "0eb052d0-fd51-43e6-aa33-ecdbf77a5d40", license: ccBy("3.0")
  },
  {
    id: "big-buck-bunny", title: "Big Buck Bunny", genre: "Hài", year: 2008, duration: 596,
    description: "Một chú thỏ hiền lành tìm cách đối phó với ba kẻ chuyên quấy rối trong rừng.",
    uuid: "bf1f3fb5-b119-4f9f-9930-8e20e892b898", license: ccBy("3.0")
  },
  {
    id: "tears-of-steel", title: "Tears of Steel", genre: "Viễn tưởng", year: 2012, duration: 734,
    description: "Những nhà khoa học và chiến binh tập hợp ở Amsterdam để ngăn đội quân robot.",
    uuid: "8533ea43-4271-4a57-9694-e9d0b35e1aa1", license: ccBy("3.0")
  }
];

export const films = entries.map(({ uuid, file, ...film }) => ({
  ...film,
  kind: "film",
  author: film.year < 2019 ? "Blender Foundation" : "Blender Studio",
  credit: `Blender Foundation | studio.blender.org/projects/${film.id}`,
  image: `media/${film.id}.webp`,
  media: `https://video.blender.org/object-storage/web_videos/${file || uuid}-720.mp4`,
  source: `https://video.blender.org/videos/watch/${uuid}`
}));
