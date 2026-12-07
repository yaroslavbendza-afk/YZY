import SoundbarDrawer from "../../src/components/soundbar/SoundbarDrawer/SoundbarDrawer";
import StemStudio from "../../src/pages/StemStudio/StemStudio";
import { track } from "./fixtures";

const readyJob = {
  id: "job-1",
  title: track.title,
  status: "ready",
  progress: 100,
  track,
};

describe("SoundbarDrawer", () => {
  it("shows the idle state and calls the close handler", () => {
    const close = cy.stub().as("close");
    cy.mount(<SoundbarDrawer isOpen onClose={close} />);
    cy.get("dialog[open]").should("contain.text", "No track playing");
    cy.get('[aria-label="Reset mix"]').should("not.exist");
    cy.get('[aria-label="Close Soundbar"]').click();
    cy.get("@close").should("have.been.calledOnce");
  });

  it("shows the audio source and dispatches the mix and transport controls", () => {
    const mode = cy.stub().as("mode");
    const pause = cy.stub().as("pause");
    const mute = cy.stub().as("mute");
    const solo = cy.stub().as("solo");
    const level = cy.stub().as("level");
    const speed = cy.stub().as("speed");
    const reset = cy.stub().as("reset");
    cy.mount(
      <SoundbarDrawer
        isOpen
        currentTrack={track}
        isPlaying
        progress={8}
        audioStatus="playing"
        audioMode="stems"
        onAudioModeChange={mode}
        onTogglePlay={pause}
        onStemMute={mute}
        onStemSolo={solo}
        onStemLevel={level}
        onSpeedChange={speed}
        onResetMix={reset}
      />,
    );
    cy.get('[aria-label="Signal preview"]').should(
      "contain.text",
      "Playing stems",
    );
    cy.get('[aria-label="Stem Player position"]').should(
      "have.attr",
      "aria-valuetext",
      "0:08 / 0:24",
    );
    cy.contains("button", /^Stems$/).should(
      "have.attr",
      "aria-pressed",
      "true",
    );
    cy.contains("button", /^Original$/).click();
    cy.get('[aria-label="Pause in Stem Player"]').click();
    cy.get('[aria-label="Mute bass"]').click();
    cy.get('[aria-label="Solo drums"]').click();
    cy.get('[aria-label="Bass level"]').focus();
    cy.press(Cypress.Keyboard.Keys.LEFT);
    cy.get('[aria-label="Reset mix"]').click();
    cy.get("@mode").should("have.been.calledOnceWithExactly", "original");
    cy.get("@pause").should("have.been.calledOnce");
    cy.get("@mute").should("have.been.calledOnceWithExactly", "bass");
    cy.get("@solo").should("have.been.calledOnceWithExactly", "drums");
    cy.get("@level").should("have.been.calledOnceWithExactly", "bass", 99);
    cy.get("@reset").should("have.been.calledOnce");
    cy.get("@speed").should("have.been.calledOnceWithExactly", 1);
  });

  it("shows the original waveform and exposes retry, mode and speed controls", () => {
    const mode = cy.stub().as("mode");
    const play = cy.stub().as("play");
    const speed = cy.stub().as("speed");
    cy.mount(
      <SoundbarDrawer
        isOpen
        currentTrack={track}
        audioMode="original"
        audioStatus="error"
        progress={12}
        waveforms={{ original: [0.2, 0.4, 0.8, 1] }}
        onAudioModeChange={mode}
        onTogglePlay={play}
        onSpeedChange={speed}
      />,
    );
    cy.get('[aria-label="Signal preview"]').should(
      "contain.text",
      "Audio unavailable. Press Play to retry.",
    );
    cy.get('[aria-label="Signal preview"] [data-played="true"]').should(
      "have.length",
      2,
    );
    cy.get('[aria-label="Play in Stem Player"]').click();
    cy.contains("button", /^Stems$/).click();
    cy.get('input[aria-label="Speed"]').focus();
    cy.press(Cypress.Keyboard.Keys.RIGHT);
    cy.get("@play").should("have.been.calledOnce");
    cy.get("@mode").should("have.been.calledOnceWithExactly", "stems");
    cy.get("@speed").should("have.been.calledOnceWithExactly", 1.01);
  });
});

describe("StemStudio", () => {
  it("rejects a non-audio file before sending it to the API", () => {
    cy.intercept("GET", "/api/stems/jobs", { jobs: [] });
    cy.intercept("POST", "/api/stems/jobs*").as("upload");
    cy.mount(<StemStudio />);
    cy.get("#stem-track").selectFile({
      contents: Cypress.Buffer.from("invalid audio"),
      fileName: "notes.txt",
    });
    cy.contains("button", "Split track").click();
    cy.get("[role=alert]").should("have.text", "Choose an MP3 or WAV file.");
    cy.get("@upload.all").should("have.length", 0);
  });

  it("uploads a WAV, shows processing and plays the completed result", () => {
    cy.clock(null, ["setTimeout", "clearTimeout"]);
    const play = cy.stub().as("play");
    const processing = {
      id: readyJob.id,
      title: readyJob.title,
      status: "processing",
      progress: 40,
    };
    let uploaded = false;
    let checks = 0;
    cy.intercept("GET", "/api/stems/jobs", (request) => {
      const jobs = !uploaded ? [] : [checks++ === 0 ? processing : readyJob];
      request.reply({ jobs });
    }).as("jobs");
    cy.intercept({ method: "POST", pathname: "/api/stems/jobs" }, (request) => {
      uploaded = true;
      request.reply(202, { job: { ...processing, progress: 0 } });
    }).as("upload");
    cy.mount(<StemStudio onPlay={play} />);
    cy.wait("@jobs");
    cy.get("#stem-track").selectFile({
      contents: "public/assets/audio/night-drive/drums.wav",
      fileName: "Night Drive.wav",
    });
    cy.contains("button", "Split track").click();
    cy.wait("@upload").then(({ request }) => {
      expect(request.query.title).to.equal(track.title);
      expect(request.headers["content-type"]).to.equal("audio/wav");
    });
    cy.wait("@jobs");
    // The refreshed progress confirms that StemStudio has scheduled the poll.
    cy.get('progress[aria-label="Separation progress for Night Drive"]').should(
      "have.attr",
      "value",
      "40",
    );
    cy.contains("button", "Split track").should("be.disabled");
    cy.tick(1500);
    cy.contains("button", "Play stems").click();
    cy.get("@play").should("have.been.calledOnceWithExactly", track);
  });

  it("refreshes the job list after an API failure", () => {
    cy.intercept("GET", "/api/stems/jobs", { body: { jobs: [readyJob] } });
    cy.intercept(
      { method: "GET", url: "/api/stems/jobs", times: 1 },
      {
        statusCode: 500,
        body: { message: "Unable to read jobs." },
      },
    );
    cy.mount(<StemStudio />);
    cy.get("[role=alert]").should("have.text", "Unable to read jobs.");
    cy.contains("button", "Refresh jobs").click();
    cy.contains("button", "Play stems").should("be.visible");
    cy.get("[role=alert]").should("not.exist");
  });

  it("displays an upload rejection and re-enables the file form", () => {
    cy.intercept("GET", "/api/stems/jobs", { jobs: [] });
    cy.intercept(
      { method: "POST", pathname: "/api/stems/jobs" },
      {
        statusCode: 409,
        body: { message: "A track is already being separated." },
      },
    ).as("uploadRejected");
    cy.mount(<StemStudio />);
    cy.get("#stem-track").selectFile({
      contents: Cypress.Buffer.from("mp3 payload"),
      fileName: ".mp3",
    });
    cy.contains("button", "Split track").click();
    cy.wait("@uploadRejected").then(({ request }) => {
      expect(request.query.title).to.equal("Separated track");
      expect(request.headers["content-type"]).to.equal("audio/mpeg");
    });
    cy.get("[role=alert]").should(
      "have.text",
      "A track is already being separated.",
    );
    cy.get("#stem-track").should("be.enabled");
    cy.contains("button", "Split track").should("be.enabled");
  });

  it("shows a failed separation without offering playback", () => {
    cy.intercept("GET", "/api/stems/jobs", {
      jobs: [
        {
          id: readyJob.id,
          title: readyJob.title,
          status: "failed",
          error: "The audio could not be decoded.",
        },
      ],
    });
    cy.mount(<StemStudio />);
    cy.contains("h3", readyJob.title).should("be.visible");
    cy.get("[role=alert]").should(
      "have.text",
      "The audio could not be decoded.",
    );
    cy.contains("button", "Play stems").should("not.exist");
  });
});
