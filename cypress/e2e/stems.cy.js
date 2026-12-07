describe("Stem playback", () => {
  it("shows the server error for an invalid audio file and keeps the upload form usable", () => {
    cy.request("POST", "/api/auth/demo");
    cy.intercept({ method: "POST", pathname: "/api/stems/jobs" }).as("upload");
    cy.visit("/stems");
    cy.contains("h1", "Stem Studio").should("be.visible");
    cy.get("#stem-track").selectFile({
      contents: Cypress.Buffer.from(
        "This file contains text instead of audio.",
      ),
      fileName: "Invalid recording.wav",
      mimeType: "audio/wav",
    });
    cy.contains("button", "Split track").click();

    cy.wait("@upload").its("response.statusCode").should("eq", 400);
    cy.get('[role="alert"]').should(
      "have.text",
      "The upload is not a valid MP3 or WAV file.",
    );
    cy.get("#stem-track").should("be.enabled");
    cy.contains("button", "Split track").should("be.enabled");
    cy.request("/api/stems/jobs").its("body.jobs").should("be.empty");
  });

  it("plays EDEN BBY and switches to its synchronized stems at the same position", () => {
    cy.viewport(1280, 820);
    cy.intercept("GET", "/assets/audio/eden-bby/original.mp3").as("original");
    cy.intercept(
      "GET",
      /\/assets\/audio\/eden-bby\/(vocals|drums|bass|other)\.mp3$/,
    ).as("edenStem");
    cy.visit("/");
    cy.get('[aria-label="Soundbar stem mixer"]').click();
    cy.get("dialog[open] h2").should("have.text", "Soundbar");
    cy.contains("No track playing").should("be.visible");
    cy.get("dialog[open]").find('input[type="range"]').should("not.exist");
    cy.get('[aria-label="Reset mix"]').should("not.exist");
    cy.get('[aria-label="Close Soundbar"]').click();
    cy.get('[aria-label="Play EDEN BBY"]').click();
    cy.wait("@original").its("response.statusCode").should("eq", 200);
    cy.contains("main button", /^Stem Player$/).click();
    cy.contains("Playing original").should("be.visible");
    cy.get('[aria-label="Stem Player position"]')
      .then(([input]) => {
        const { HTMLInputElement, Event } = input.ownerDocument.defaultView;
        const setValue = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set;
        setValue.call(input, "73");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      })
      .should(($input) => {
        expect(Number($input.val())).to.be.within(72, 78);
      });
    cy.contains("button", /^Stems$/).click();
    cy.wait(["@edenStem", "@edenStem", "@edenStem", "@edenStem"]).each(
      ({ response }) => {
        expect(response.statusCode).to.eq(200);
      },
    );
    cy.contains("Playing stems").should("be.visible");
    cy.get('[aria-label="Stem Player position"]').should(($input) => {
      expect(Number($input.val())).to.be.within(72, 78);
    });
    cy.get('[aria-label="Signal preview"] [data-played]').should(
      "have.length",
      64,
    );
    cy.get('[aria-label="Solo vocals"]')
      .click()
      .should("have.attr", "aria-pressed", "true");
    cy.get('[aria-label="Close Soundbar"]').click();
    cy.viewport(390, 740);
    cy.get('[aria-label="Soundbar stem mixer"]').click();
    cy.get('[aria-label="Bass level"]').should("be.visible");
    cy.get('[aria-label="Solo vocals"]').should(
      "have.attr",
      "aria-pressed",
      "true",
    );
  });

  it("uploads a track, waits for separation and plays all four returned stems", () => {
    const job = {
      id: "separation-demo",
      title: "My track",
      status: "processing",
      progress: 30,
    };
    const root = `/api/stems/jobs/${job.id}/audio`;
    const stems = Object.fromEntries(
      ["vocals", "drums", "bass", "other"].map((name) => [
        name,
        `${root}/${name}`,
      ]),
    );
    const track = {
      id: job.id,
      title: job.title,
      artist: "Your upload",
      duration: "0:16",
      durationSeconds: 16,
      isUpload: true,
      stems,
    };
    let submitted = false;
    let polls = 0;
    cy.request("POST", "/api/auth/demo");
    cy.intercept("POST", "/api/stems/jobs?*", (request) => {
      expect(request.headers["content-type"]).to.eq("audio/wav");
      expect(request.query.title).to.eq(job.title);
      submitted = true;
      request.reply(202, { job });
    }).as("uploadAudio");
    cy.intercept("GET", "/api/stems/jobs", (request) => {
      const result =
        ++polls > 1 && submitted
          ? { ...job, status: "ready", progress: 100, track }
          : job;
      request.reply({ jobs: submitted ? [result] : [] });
    }).as("listJobs");
    cy.intercept("GET", `${root}/*`, {
      fixture: "../../public/assets/audio/night-drive/drums.wav,null",
      headers: { "Content-Type": "audio/wav" },
    }).as("separatedAudio");
    cy.visit("/");
    cy.contains("Split your own track").click();
    cy.wait("@listJobs");
    cy.get('input[type="file"]').selectFile({
      contents: "public/assets/audio/night-drive/drums.wav",
      fileName: "My track.wav",
      mimeType: "audio/wav",
    });
    cy.contains("button", "Split track").click();
    cy.wait("@uploadAudio").its("response.statusCode").should("eq", 202);
    cy.contains("button", "Play stems").click();
    cy.wait([
      "@separatedAudio",
      "@separatedAudio",
      "@separatedAudio",
      "@separatedAudio",
    ]);
    cy.contains("Playing stems").should("be.visible");
    cy.get('[aria-label="Solo vocals"]')
      .click()
      .should("have.attr", "aria-pressed", "true");
    cy.get('[aria-label="Other level"]').should("exist");
  });

  it("starts synchronized audio, changes actual stem gains and pauses the transport", () => {
    cy.intercept("GET", "/api/tracks", {
      tracks: [
        {
          id: "stem-sync-test",
          title: "Stem sync test",
          artist: "YZY",
          duration: "0:24",
          imageSrc: "/assets/images/playlist-placeholder.svg",
          stems: Object.fromEntries(
            ["drums", "bass", "melody"].map((name) => [
              name,
              `/assets/audio/night-drive/${name}.wav`,
            ]),
          ),
        },
      ],
    });
    cy.intercept("GET", "/assets/audio/night-drive/*.wav").as("stem");
    cy.visit("/", {
      onBeforeLoad(window) {
        const prototype = window.AudioContext.prototype;
        const createSource = prototype.createBufferSource;
        const createGain = prototype.createGain;
        window.audioNodes = { gains: [], starts: [] };
        prototype.createGain = function () {
          const node = createGain.call(this);
          window.audioNodes.gains.push(
            Cypress.sinon.spy(node.gain, "setTargetAtTime"),
          );
          return node;
        };
        prototype.createBufferSource = function () {
          const node = createSource.call(this);
          window.audioNodes.starts.push(Cypress.sinon.spy(node, "start"));
          return node;
        };
      },
    });

    cy.get('[aria-label="Play Stem sync test"]').click();
    cy.wait(["@stem", "@stem", "@stem"]).each(({ response }) => {
      expect(response.statusCode).to.eq(200);
    });
    cy.get('[aria-label="Track progress"]').should(($input) => {
      expect(Number($input.val())).to.be.greaterThan(0);
    });
    cy.window()
      .its("audioNodes.starts")
      .should((starts) => {
        expect(starts).to.have.length(3);
        const scheduled = starts.map((spy) => spy.firstCall.args);
        expect(scheduled[1]).to.deep.eq(scheduled[0]);
        expect(scheduled[2]).to.deep.eq(scheduled[0]);
      });

    cy.get('[aria-label="Soundbar stem mixer"]').click();
    cy.contains("Playing stems").should("be.visible");
    cy.get('[aria-label="Solo bass"]')
      .click()
      .should("have.attr", "aria-pressed", "true");
    cy.window()
      .its("audioNodes.gains")
      .should(([, drums, bass, melody]) => {
        expect(
          [drums, bass, melody].map((spy) => spy.lastCall.args[0]),
        ).to.deep.eq([0, 1, 0]);
      });
    cy.get('[aria-label="Close Soundbar"]').click();
    cy.get('footer [aria-label="Pause"]').click();
    cy.get('footer [aria-label="Play"]').should("exist");
    cy.get('[aria-label="Soundbar stem mixer"]').click();
    cy.contains("Paused").should("be.visible");
  });
});
