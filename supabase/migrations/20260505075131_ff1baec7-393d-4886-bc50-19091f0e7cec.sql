-- Allow approvers to view all profiles
CREATE POLICY "Approvers can view all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'approver'));

-- Allow approvers to view all user_roles
CREATE POLICY "Approvers can view all roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'approver'));

-- Allow approvers to insert ONLY the 'agent' role
CREATE POLICY "Approvers can grant agent role"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'approver') AND role = 'agent');