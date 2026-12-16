import "@cypress/code-coverage/support";
import { mount } from "cypress/react";
import "../../src/styles/global.css";

Cypress.Commands.add("mount", mount);
