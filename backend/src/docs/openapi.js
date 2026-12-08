import { separatedStemNames } from "../../../shared/stemConfig.js";

const string = { type: "string" };
const trackIds = { type: "array", items: string };
const binary = { schema: { type: "string", format: "binary" } };
const trackId = { ...string, example: "eden-bby" };
const title = { ...string, minLength: 1, maxLength: 100 };
const description = { ...string, maxLength: 500 };
const name = {
  ...string,
  minLength: 1,
  maxLength: 100,
  example: "Test Listener",
};
const email = {
  ...string,
  format: "email",
  maxLength: 254,
  example: "testing@example.com",
};
const password = {
  ...string,
  format: "password",
  minLength: 8,
  maxLength: 128,
  example: "test-pass-123",
};
const cookieAuth = [{ sessionCookie: [] }];

function object(properties, required = Object.keys(properties)) {
  return { type: "object", properties, required };
}

function ref(name) {
  return { $ref: `#/components/schemas/${name}` };
}

function json(schema) {
  return { "application/json": { schema } };
}

function body(schema, required = true) {
  return { required, content: json(schema) };
}

function parameter(name, location, description) {
  return {
    name,
    in: location,
    description,
    required: location === "path",
    schema: string,
  };
}

function ok(description, schema) {
  return { description, ...(schema && { content: json(schema) }) };
}

const errorMessages = {
  400: "Неправильні дані запиту",
  401: "Потрібен вхід або облікові дані неправильні",
  403: "Дію заборонено",
  404: "Пісню або плейлист не знайдено",
  409: "Email уже зайнятий",
  413: "Тіло запиту завелике",
  415: "Потрібен формат application/json",
  500: "Внутрішня помилка сервера",
};

function responses(status, success, ...errors) {
  const result = { [status]: success };
  for (const code of [...errors, 500])
    result[code] = ok(errorMessages[code], ref("Error"));
  return result;
}

function sessionResponse(description) {
  return {
    ...ok(description, object({ user: ref("User") })),
    headers: {
      "Set-Cookie": {
        description: "Браузер зберігає cookie сесії.",
        schema: string,
      },
    },
  };
}

const playlistParameter = parameter(
  "id",
  "path",
  "ID плейлиста з відповіді API.",
);
const trackParameter = parameter("trackId", "path", "ID пісні з каталогу.");
const likesResponse = ok(
  "Оновлений список ID вподобаних пісень",
  object({ likedTrackIds: trackIds }),
);
const playlistResponse = ok(
  "Збережений плейлист",
  object({ playlist: ref("Playlist") }),
);
const jobId = parameter("id", "path", "ID завдання з відповіді API.");
const jobResponse = ok("Стан розділення", object({ job: ref("StemJob") }));

export const openApi = {
  openapi: "3.0.3",
  info: {
    title: "YZY Music API",
    version: "1.0.0",
    description:
      "Локальне API каталогу, плейлистів і вподобань. Для приватних запитів виконай Auth → POST /auth/demo через Try it out. Браузер автоматично передасть cookie в наступних запитах. Тестовий акаунт має спільну бібліотеку для всіх, хто вибирає демовхід. Для окремої бібліотеки скористайся реєстрацією.",
  },
  servers: [{ url: "/api" }],
  tags: ["Auth", "Tracks", "Playlists", "Likes", "Stems"].map((name) => ({
    name,
  })),
  paths: {
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Створити акаунт і ввійти",
        requestBody: body(object({ name, email, password })),
        responses: responses(
          201,
          sessionResponse("Акаунт створено"),
          400,
          403,
          409,
          413,
          415,
        ),
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Увійти за email і паролем",
        requestBody: body(
          object({ email, password: { ...password, minLength: 1 } }),
        ),
        responses: responses(
          200,
          sessionResponse("Вхід виконано"),
          400,
          401,
          403,
          413,
          415,
        ),
      },
    },
    "/auth/demo": {
      post: {
        tags: ["Auth"],
        summary: "Увійти в тестовий акаунт",
        responses: responses(200, sessionResponse("Демовхід виконано"), 403),
      },
    },
    "/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Отримати поточного користувача",
        security: cookieAuth,
        responses: responses(
          200,
          ok("Поточний користувач", object({ user: ref("User") })),
          401,
        ),
      },
    },
    "/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Завершити сесію й очистити cookie",
        responses: responses(204, ok("Вихід виконано"), 403),
      },
    },
    "/tracks": {
      get: {
        tags: ["Tracks"],
        summary: "Список пісень і пошук",
        parameters: [
          parameter(
            "q",
            "query",
            "Збіг у назві, виконавці або жанрі. Наприклад, Kanye.",
          ),
          parameter("genre", "query", "Точний жанр. Наприклад, CLASSICS."),
        ],
        responses: responses(
          200,
          ok(
            "Знайдені пісні",
            object({ tracks: { type: "array", items: ref("Track") } }),
          ),
        ),
      },
    },
    "/playlists": {
      get: {
        tags: ["Playlists"],
        summary: "Готові добірки та власні плейлисти",
        security: [{}, ...cookieAuth],
        responses: responses(
          200,
          ok(
            "Доступні плейлисти",
            object({ playlists: { type: "array", items: ref("Playlist") } }),
          ),
        ),
      },
      post: {
        tags: ["Playlists"],
        summary: "Створити плейлист",
        description:
          "Назва й перша пісня необов’язкові. Якщо назву не задано, сервер призначить вільний номер My Playlist #N.",
        security: cookieAuth,
        requestBody: body(object({ title, trackId }, []), false),
        responses: responses(
          201,
          playlistResponse,
          400,
          401,
          403,
          404,
          413,
          415,
        ),
      },
    },
    "/playlists/{id}": {
      parameters: [playlistParameter],
      patch: {
        tags: ["Playlists"],
        summary: "Змінити назву або опис власного плейлиста",
        security: cookieAuth,
        requestBody: body(object({ title, description }, []), false),
        responses: responses(
          200,
          playlistResponse,
          400,
          401,
          403,
          404,
          413,
          415,
        ),
      },
      delete: {
        tags: ["Playlists"],
        summary: "Видалити власний плейлист",
        security: cookieAuth,
        responses: responses(204, ok("Плейлист видалено"), 401, 403, 404),
      },
    },
    "/playlists/{id}/tracks": {
      parameters: [playlistParameter],
      post: {
        tags: ["Playlists"],
        summary: "Додати пісню без дублювання",
        security: cookieAuth,
        requestBody: body(object({ trackId })),
        responses: responses(
          200,
          playlistResponse,
          400,
          401,
          403,
          404,
          413,
          415,
        ),
      },
    },
    "/playlists/{id}/tracks/{trackId}": {
      parameters: [playlistParameter, trackParameter],
      delete: {
        tags: ["Playlists"],
        summary: "Прибрати пісню з плейлиста",
        security: cookieAuth,
        responses: responses(200, playlistResponse, 401, 403, 404),
      },
    },
    "/likes": {
      get: {
        tags: ["Likes"],
        summary: "Отримати вподобання",
        security: cookieAuth,
        responses: responses(200, likesResponse, 401),
      },
      post: {
        tags: ["Likes"],
        summary: "Зберегти вподобання",
        security: cookieAuth,
        requestBody: body(object({ trackId })),
        responses: responses(200, likesResponse, 400, 401, 403, 404, 413, 415),
      },
    },
    "/likes/{trackId}": {
      parameters: [trackParameter],
      delete: {
        tags: ["Likes"],
        summary: "Прибрати вподобання",
        security: cookieAuth,
        responses: responses(200, likesResponse, 401, 403, 404),
      },
    },
    "/stems/jobs": {
      post: {
        tags: ["Stems"],
        summary: "Розділити завантажений трек за допомогою SCNet",
        description:
          "Передайте MP3 або WAV у тілі запиту. Розмір до 40 МБ, тривалість від 1 секунди до 3 хвилин.",
        security: cookieAuth,
        parameters: [
          { ...parameter("title", "query", "Назва треку."), schema: title },
        ],
        requestBody: {
          required: true,
          content: { "audio/wav": binary, "audio/mpeg": binary },
        },
        responses: {
          ...responses(
            202,
            {
              ...jobResponse,
              description: "Завдання прийнято в обробку",
              headers: {
                Location: {
                  description: "Шлях для перевірки стану завдання.",
                  schema: string,
                },
              },
            },
            400,
            401,
            403,
            413,
          ),
          409: ok("Сервер уже обробляє трек", ref("Error")),
          415: ok("Потрібен MP3 або WAV", ref("Error")),
        },
      },
      get: {
        tags: ["Stems"],
        summary: "Отримати недавні завдання поточного користувача",
        security: cookieAuth,
        responses: responses(
          200,
          ok(
            "Список завдань",
            object({ jobs: { type: "array", items: ref("StemJob") } }),
          ),
          401,
        ),
      },
    },
    "/stems/jobs/{id}": {
      parameters: [jobId],
      get: {
        tags: ["Stems"],
        summary: "Перевірити стан розділення треку",
        security: cookieAuth,
        responses: {
          ...responses(200, jobResponse, 401),
          404: ok("Завдання недоступне", ref("Error")),
        },
      },
    },
    "/stems/jobs/{id}/audio/{stem}": {
      parameters: [
        jobId,
        {
          ...parameter("stem", "path", "Назва аудіодоріжки."),
          schema: { ...string, enum: separatedStemNames },
        },
      ],
      get: {
        tags: ["Stems"],
        summary: "Отримати готову доріжку у форматі WAV",
        security: cookieAuth,
        responses: {
          ...responses(
            200,
            { description: "Стерео WAV", content: { "audio/wav": binary } },
            401,
          ),
          404: ok("Доріжка недоступна", ref("Error")),
        },
      },
    },
  },
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "yzy_session",
        description:
          "Cookie HttpOnly. Виконай вхід в API. Браузер передає її автоматично.",
      },
    },
    schemas: {
      User: object({ id: string, name: string, email }),
      StemJob: object(
        {
          id: string,
          title,
          status: { ...string, enum: ["processing", "ready", "failed"] },
          progress: { type: "integer", minimum: 0, maximum: 100 },
          error: string,
          track: ref("SeparatedTrack"),
        },
        ["id", "title", "status", "progress"],
      ),
      SeparatedTrack: object({
        id: string,
        title,
        artist: string,
        duration: string,
        durationSeconds: { type: "number" },
        imageSrc: string,
        isUpload: { type: "boolean", enum: [true] },
        stems: object(
          Object.fromEntries(separatedStemNames.map((name) => [name, string])),
        ),
      }),
      Track: object(
        {
          id: string,
          index: string,
          title: string,
          artist: string,
          genre: string,
          duration: string,
          durationSeconds: { type: "number" },
          imageSrc: string,
          audioSrc: { ...string, description: "Шлях до оригінального аудіо." },
          stems: {
            type: "object",
            properties: Object.fromEntries(
              [...separatedStemNames, "melody"].map((name) => [name, string]),
            ),
            description: "Шляхи до окремих MP3- або WAV-доріжок треку.",
          },
        },
        ["id", "index", "title", "artist", "genre", "duration", "imageSrc"],
      ),
      Playlist: object({
        id: string,
        title,
        description,
        imageSrc: string,
        trackIds,
        songCount: { type: "integer", minimum: 0 },
        editable: { type: "boolean" },
      }),
      Error: object({ message: string }),
    },
  },
};
