# THRIVE – MY ENGLISH DAY

THRIVE is an internal employee English Learning website for CCPBM. It helps employees practice English through a daily Word of the Day (WOD) and Phrase of Day (POD).


## Project Overview 
The website is designed to make everyday English practice simple and engaging. 

Employees can: 
* View the daily word of the day and phrase of the day 
* Read definitions and examples 
* Submit comments containing the target word or phrase 
* Like comments from other employees 
* Save learning content to revisit later 
* Search and filter learning content

Adminstrators can manage learning content and select which WOD and POD appear on the TV display. 

The website is intended to be accessed by CCPBM employees through the company's approved environment. Production access, identity integration, hosting and data storage must be cooridinated with CCPBM IT. 

## Main Features 

### 1. Word of the Day (WOD)
* Display a selected or latest published word 
* Show its definition and example sentence 
* Allow employees to submit comments using the target word 
* Allow employees to save the content 
* Show comments associated with the word 

### 2. Phrase of the Day (POD)
* Display a selected or latest published phrase 
* Show its meaning and example sentence 
* Allow employees to submit comments using the target phrase 
* Allow employees to save the content 
* Show comments associated with the phrase 

### 3. Learning Content Categories 
The learning content area supports: 
* All- words and phrases together 
* Words- WOD content 
* Phrase - POD content
* Saved - content saved by the current employee 
Search should be case-insensitive and should highlight complete matching or phrase while preserving the original sentence and punctuation

### 4. Comments and Community Wall 
* Employees can comment on WOD and POD content 
* Comments can be added to previous learning content 
* Employees can like comments using a heart reaction 
* Comments are associated with their original content item 
* The community wall on the TV display shows comments for the currently selected WOD and POD only 

### 5. Favourite/ Saved Content 
Employees can save WOD and POD items and view them in the Saved category 
Saved status belong to employee and show persist across sessions when connected ot the production data store. 

### 6. Admin Content Management 
Authorized adminstration can: 
* Create and edit WOD/POD content 
* Save content as a draft 
* Schedule or publish content, where supported by the implementation 
* Manage existing content 
* Select the WOD and POD shown on the TV display 
Adminstration permissions must be enforced by the backend not only by hiding frontend controls. 

### 7. Dashboard and Analytics 
The admin dashboard is intended to show figures calculated from application data such as: 
* Participants 
* Expressions/ Comments shared
* Comment reactions 
Production dashboard figures must come from the connected data store. Mock or illustrative values must not be presented as live business metrics 

### 8. TV Display 
The TV display is a read-only view intended for shared screens
* Display one WOD and POD 
* Use the adminstrators' selected items when a selection exists 
* Otherwise, fall back to the latest published WOD and latested published POD 
* Show comments associated with those two displayed items
only 
* Do not expose private employee informaiton 

## Technology Stack 
The project has been developed using the following technologies and planned integrations. Confirm the current package files and implementation before changing versions or setup commands. 

| Layer | Technology | Purpose | 
|---|---|---|
| Frontend | React | Builds the user interface |
| Language | Typescript | Provides type safety |
| Styling | Tailwind CSS | Styles the website | 
| Frameword | TanStack Start | Application framework and routing | 
| Build Tooling | Vite | Development server and build process | 
| Backend | Node.js + Express | Handles API requests |
| Database | Azure Cosmo DB | Stores Application Data |
| Authentication | Microsoft Entra ID | Manages Employee Sign-in| 
| Email Workflow | Power Automate | Outlook publication emails | 

## Applciation Architecture 

Employee/ Adminstrator/ TV display 


## API and Data Persistence 
The frontend should use the backend API for application data rather than testing browser state as the permanant source of truth

Expected API capabilities include: 
* Retrieve WOD/ POD content 
* Create, update, publish and retrieve content through authorized admin operations 
* Retrieve comments for a content item 
* Submit comments 
* Like or unlike comments


See [publishing and Outlook integration](docs/publishing-integration.md) for the separate Node.js, Azure Cosmos DB, Microsoft Entra ID, and Microsoft Graph handoff. Brand fonts and colors are configurable in `src/styles.css`; the shared brand uses `public/logo.png`.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/56bd3ae7-c560-4e31-b1ac-14e21570ad66).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
