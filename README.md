# Document Workspace

A working portfolio demo of an employee document management system. It uses fictional employee records and sample PDFs. Use synthetic files when trying uploads.

![Document Workspace dashboard with synthetic records](screenshots/dashboard-demo.png)

## Try the demo

Choose **Try as HR** or **Try as Employee** on the sign-in page. You can also use the credentials below to sign in and confirm downloads. [Open the live demo](https://saildms.vercel.app/).

| Role | Username | Password |
| --- | --- | --- |
| HR | `demo-hr` | `WorkspaceDemo1!` |
| Employee | `demo-employee` | `EmployeeDemo1!` |
| Admin | `demo-admin` | `WorkspaceDemo1!` |

- Browse employee records and manage required document categories.
- Upload and preview PDFs, manage active and inactive versions, and download individual files or employee ZIP archives.
- Search employees and documents by status, category, date, and other record fields.
- Use the Admin role to manage HR accounts and review the activity log.
- Use the Employee role to view and download documents from its own sample record.

Each browser gets its own temporary workspace. The hosted demo stores its state in private Vercel Blob storage with automatic expiry. PDF uploads are limited to 512 KB each.

## Run locally

Use Node.js 22 and npm.

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000. Local mode stores the demo workspace in memory and resets it when the server restarts. Run `npm run typecheck` and `npm run build` to verify changes.

## Deployment

Deploy the `frontend` directory as a Next.js project on Vercel and connect a **private** Vercel Blob store to the project. Keep storage credentials in the Vercel environment. The Next.js app serves both the interface and the same-origin API.
