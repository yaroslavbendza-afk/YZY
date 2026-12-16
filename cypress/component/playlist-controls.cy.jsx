import { MemoryRouter } from "react-router";
import PlaylistCard from "../../src/components/playlist/PlaylistCard/PlaylistCard";
import PlaylistList from "../../src/components/playlist/PlaylistList/PlaylistList";
import PlaylistPicker from "../../src/components/playlist/PlaylistPicker/PlaylistPicker";
import TrackActions from "../../src/components/playlist/TrackActions/TrackActions";
import TrackItem from "../../src/components/playlist/TrackItem/TrackItem";
import RequestState from "../../src/components/ui/RequestState/RequestState";
import { playlist, track } from "./fixtures";

describe("PlaylistCard", () => {
  it("links to its playlist, marks the active route and describes the song count", () => {
    cy.mount(
      <MemoryRouter initialEntries={["/playlist/road-trip"]}>
        <PlaylistCard {...playlist} />
      </MemoryRouter>,
    );
    cy.get("a[aria-current=page]").should(
      "have.attr",
      "href",
      "/playlist/road-trip",
    );
    cy.get("a")
      .should("contain.text", "Road Trip")
      .and("contain.text", "1 song");
  });
});

describe("PlaylistList", () => {
  it("renders every playlist in the supplied order", () => {
    const second = { id: "late", title: "Late Night", songCount: 3 };
    cy.mount(
      <MemoryRouter>
        <PlaylistList playlists={[playlist, second]} />
      </MemoryRouter>,
    );
    cy.get("li").should("have.length", 2);
    cy.get("li").first().should("contain.text", "Road Trip");
    cy.get("li")
      .last()
      .should("contain.text", "Late Night")
      .and("contain.text", "3 songs");
  });
});

describe("PlaylistPicker", () => {
  it("blocks duplicates, selects a destination and closes on Escape", () => {
    const add = cy.stub().resolves().as("add");
    const close = cy.stub().as("close");
    const available = {
      ...playlist,
      id: "new",
      title: "New collection",
      trackIds: [],
      songCount: 0,
    };
    cy.mount(
      <PlaylistPicker
        track={track}
        playlists={[playlist, available]}
        onAdd={add}
        onClose={close}
      />,
    );
    cy.get("dialog[open]").should("be.visible");
    cy.contains("button", "Road Trip")
      .should("be.disabled")
      .and("contain.text", "Already added");
    cy.contains("button", "New collection").click();
    cy.get("@add").should("have.been.calledOnceWithExactly", "new");
    cy.get("dialog").trigger("cancel");
    cy.get("@close").should("have.been.calledOnce");
  });

  it("reports a save error and allows a retry", () => {
    const create = cy.stub().as("create");
    create.onFirstCall().rejects(new Error("Cannot save yet."));
    create.onSecondCall().resolves();
    cy.mount(<PlaylistPicker track={track} playlists={[]} onCreate={create} />);
    cy.contains("Create a playlist to save this song.").should("be.visible");
    cy.contains("button", "Create playlist and add song").click();
    cy.get("[role=alert]").should("have.text", "Cannot save yet.");
    cy.contains("button", "Create playlist and add song").click();
    cy.get("@create").should("have.been.calledTwice");
    cy.get("[role=alert]").should("not.exist");
  });
});

describe("TrackActions", () => {
  it("exposes the liked state and invokes the selected action", () => {
    const like = cy.stub().as("like");
    const add = cy.stub().as("add");
    const remove = cy.stub().as("remove");
    cy.mount(
      <TrackActions
        title={track.title}
        isLiked
        onToggleLike={like}
        onAddToPlaylist={add}
        onRemove={remove}
      />,
    );
    cy.get('[aria-label="Unlike Night Drive"]')
      .should("have.attr", "aria-pressed", "true")
      .click();
    cy.get('[aria-label="Add Night Drive to playlist"]').click();
    cy.get('[aria-label="Remove Night Drive from playlist"]').click();
    cy.get("@like").should("have.been.calledOnce");
    cy.get("@add").should("have.been.calledOnce");
    cy.get("@remove").should("have.been.calledOnce");
  });

  it("disables actions while a request is pending", () => {
    const like = cy.stub().as("like");
    cy.mount(
      <TrackActions title={track.title} onToggleLike={like} isPending />,
    );
    cy.get('[aria-label="Like Night Drive"]')
      .should("be.disabled")
      .and("have.attr", "aria-pressed", "false");
    cy.get("@like").should("not.have.been.called");
  });
});

describe("TrackItem", () => {
  it("plays a grid item by click and keyboard", () => {
    const play = cy.stub().as("play");
    cy.mount(<TrackItem {...track} onSelect={play} />);
    cy.get('[aria-label="Play Night Drive"]').click();
    cy.get('[aria-label="Play Night Drive"]').focus();
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.get("@play").should("have.been.calledTwice");
  });

  it("shows pause for an active list item and a static row for an unavailable track", () => {
    const select = cy.stub();
    cy.mount(
      <>
        <TrackItem
          {...track}
          viewMode="list"
          isActive
          isPlaying
          onSelect={select}
        />
        <TrackItem title="Unavailable" viewMode="list" />
      </>,
    );
    cy.get('[aria-label="Pause Night Drive"]').should("contain.text", "0:24");
    cy.contains("article", "Unavailable")
      .should("have.attr", "data-playable", "false")
      .and("not.have.attr", "role");
  });
});

describe("RequestState", () => {
  it("announces loading", () => {
    cy.mount(<RequestState isLoading />);
    cy.get("[role=status]").should("contain.text", "Loading");
  });

  it("shows the fallback error and calls retry", () => {
    const retry = cy.stub().as("retry");
    cy.mount(<RequestState isLoading error={new Error()} onRetry={retry} />);
    cy.get("[role=alert]").should("contain.text", "Unable to load data.");
    cy.get("[role=status]").should("not.exist");
    cy.contains("button", "Try again").click();
    cy.get("@retry").should("have.been.calledOnce");
  });
});
